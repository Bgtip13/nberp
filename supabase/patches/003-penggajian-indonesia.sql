-- Patch 003: Penggajian Indonesia (BPJS karyawan + estimasi PPh 21)
-- Aman dijalankan berulang. Jalankan di SQL Editor pada database yang SUDAH berisi tabel.
--
-- hr_income_tax_threshold sekarang berarti PTKP TAHUNAN (default Rp54.000.000 / TK-0).
-- Batas upah BPJS (Kesehatan Rp12.000.000; JP Rp10.547.400) berubah berkala: perbarui di company_settings.

ALTER TABLE public.company_settings
  ADD COLUMN IF NOT EXISTS bpjs_kes_employee_rate numeric(5,2) DEFAULT 1.0,
  ADD COLUMN IF NOT EXISTS bpjs_kes_wage_cap numeric(15,2) DEFAULT 12000000,
  ADD COLUMN IF NOT EXISTS bpjs_jht_employee_rate numeric(5,2) DEFAULT 2.0,
  ADD COLUMN IF NOT EXISTS bpjs_jp_employee_rate numeric(5,2) DEFAULT 1.0,
  ADD COLUMN IF NOT EXISTS bpjs_jp_wage_cap numeric(15,2) DEFAULT 10547400;

ALTER TABLE public.company_settings ALTER COLUMN hr_income_tax_threshold SET DEFAULT 54000000;
ALTER TABLE public.company_settings ALTER COLUMN hr_eobi_amount SET DEFAULT 0;
UPDATE public.company_settings SET hr_income_tax_threshold = 54000000 WHERE hr_income_tax_threshold IN (0, 50000);
UPDATE public.company_settings SET hr_eobi_amount = 0 WHERE hr_eobi_amount = 250;
UPDATE public.company_settings SET
  bpjs_kes_employee_rate = COALESCE(bpjs_kes_employee_rate, 1.0),
  bpjs_kes_wage_cap = COALESCE(bpjs_kes_wage_cap, 12000000),
  bpjs_jht_employee_rate = COALESCE(bpjs_jht_employee_rate, 2.0),
  bpjs_jp_employee_rate = COALESCE(bpjs_jp_employee_rate, 1.0),
  bpjs_jp_wage_cap = COALESCE(bpjs_jp_wage_cap, 10547400);

CREATE OR REPLACE FUNCTION public.process_monthly_payroll(p_payroll_period_id uuid) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_period_start date;
    v_period_end date;
    v_working_days integer;
    v_employee record;
    v_days_present integer;
    v_days_absent integer;
    v_basic_salary numeric;
    v_allowances numeric;
    v_commission numeric;
    v_overtime numeric;
    v_gross_salary numeric;
    v_income_tax numeric;
    v_eobi numeric;
    v_advance numeric;
    v_total_deductions numeric;
    v_net_salary numeric;
    v_payslip_number text;
    v_payslip_count integer := 0;
    v_tax_threshold numeric;
    v_tax_rate numeric;
    v_eobi_amount numeric;
    v_ptkp numeric;
    v_kes_rate numeric;
    v_kes_cap numeric;
    v_jht_rate numeric;
    v_jp_rate numeric;
    v_jp_cap numeric;
    v_wage numeric;
    v_bpjs_jht numeric;
    v_bpjs_jp numeric;
    v_annual_gross numeric;
    v_neto numeric;
    v_pkp numeric;
BEGIN
    -- Get period details
    SELECT start_date, end_date INTO v_period_start, v_period_end
    FROM payroll_periods
    WHERE id = p_payroll_period_id;

    -- Calculate working days (excluding Sundays)
    SELECT COUNT(*)::integer INTO v_working_days
    FROM generate_series(v_period_start, v_period_end, '1 day'::interval) d
    WHERE extract(dow from d) != 0;

    -- Pengaturan dari company_settings (PTKP tahunan & tarif/batas upah BPJS)
    SELECT
        COALESCE(hr_income_tax_threshold, 54000000),
        COALESCE(bpjs_kes_employee_rate, 1.0) / 100.0,
        COALESCE(bpjs_kes_wage_cap, 12000000),
        COALESCE(bpjs_jht_employee_rate, 2.0) / 100.0,
        COALESCE(bpjs_jp_employee_rate, 1.0) / 100.0,
        COALESCE(bpjs_jp_wage_cap, 10547400)
    INTO v_ptkp, v_kes_rate, v_kes_cap, v_jht_rate, v_jp_rate, v_jp_cap
    FROM company_settings
    LIMIT 1;

    v_ptkp := COALESCE(v_ptkp, 54000000);
    v_kes_rate := COALESCE(v_kes_rate, 0.01);
    v_kes_cap := COALESCE(v_kes_cap, 12000000);
    v_jht_rate := COALESCE(v_jht_rate, 0.02);
    v_jp_rate := COALESCE(v_jp_rate, 0.01);
    v_jp_cap := COALESCE(v_jp_cap, 10547400);

    -- Process each active employee
    FOR v_employee IN 
        SELECT id, employee_code, basic_salary, commission_rate
        FROM employees
        WHERE employment_status = 'ACTIVE'
    LOOP
        -- Get attendance
        SELECT 
            COUNT(*) FILTER (WHERE status IN ('PRESENT', 'LATE', 'HALF_DAY')),
            COUNT(*) FILTER (WHERE status = 'ABSENT')
        INTO v_days_present, v_days_absent
        FROM attendance
        WHERE employee_id = v_employee.id
          AND attendance_date BETWEEN v_period_start AND v_period_end;

        -- Calculate pro-rated basic salary
        v_basic_salary := v_employee.basic_salary * (v_days_present::numeric / v_working_days);

        -- Get allowances
        SELECT COALESCE(SUM(amount), 0)
        INTO v_allowances
        FROM employee_salary_components esc
        JOIN salary_components sc ON sc.id = esc.component_id
        WHERE esc.employee_id = v_employee.id
          AND sc.component_type = 'ALLOWANCE'
          AND sc.component_code != 'BASIC'
          AND esc.is_active = true;

        -- Calculate commission
        v_commission := calculate_employee_commission(
            v_employee.id,
            v_period_start,
            v_period_end
        );

        -- Get overtime
        SELECT COALESCE(SUM(total_amount), 0)
        INTO v_overtime
        FROM overtime_records
        WHERE employee_id = v_employee.id
          AND overtime_date BETWEEN v_period_start AND v_period_end
          AND payslip_id IS NULL;

        -- Calculate gross salary
        v_gross_salary := v_basic_salary + v_allowances + v_commission + v_overtime;

        -- Potongan BPJS porsi karyawan (dasar: gaji pokok + tunjangan tetap bulanan)
        v_wage := v_employee.basic_salary + v_allowances;
        v_bpjs_jht := v_wage * v_jht_rate;
        v_bpjs_jp := LEAST(v_wage, v_jp_cap) * v_jp_rate;
        -- v_eobi menyimpan total BPJS karyawan (Kesehatan + JHT + JP); kolom payslips.eobi dipertahankan
        v_eobi := ROUND(LEAST(v_wage, v_kes_cap) * v_kes_rate + v_bpjs_jht + v_bpjs_jp);

        -- Estimasi PPh 21 bulanan: metode tahunan (tarif progresif Pasal 17 UU HPP) / 12
        --   neto = bruto setahun - biaya jabatan (5%, maks Rp6 jt) - iuran JHT & JP
        --   PKP  = neto - PTKP (dibulatkan ke bawah ribuan)
        -- Catatan: bukan metode TER; rekonsiliasi akhir tahun dilakukan akuntan/konsultan pajak.
        v_annual_gross := v_gross_salary * 12;
        v_neto := v_annual_gross - LEAST(v_annual_gross * 0.05, 6000000) - ((v_bpjs_jht + v_bpjs_jp) * 12);
        v_pkp := FLOOR(GREATEST(v_neto - v_ptkp, 0) / 1000) * 1000;
        v_income_tax := ROUND((
              LEAST(v_pkp, 60000000) * 0.05
            + GREATEST(LEAST(v_pkp, 250000000) - 60000000, 0) * 0.15
            + GREATEST(LEAST(v_pkp, 500000000) - 250000000, 0) * 0.25
            + GREATEST(LEAST(v_pkp, 5000000000) - 500000000, 0) * 0.30
            + GREATEST(v_pkp - 5000000000, 0) * 0.35
        ) / 12);

        -- Get pending advances
        SELECT COALESCE(SUM(installment_amount), 0)
        INTO v_advance
        FROM employee_advances
        WHERE employee_id = v_employee.id
          AND status = 'ACTIVE'
          AND balance > 0;

        v_total_deductions := v_eobi + v_income_tax + v_advance;
        v_net_salary := v_gross_salary - v_total_deductions;

        -- Generate payslip number
        v_payslip_number := 'PAY-' || TO_CHAR(v_period_start, 'YYYYMM') || '-' || v_employee.employee_code;

        -- Create payslip
        INSERT INTO payslips (
            payslip_number,
            employee_id,
            payroll_period_id,
            basic_salary,
            allowances,
            commission,
            overtime,
            gross_salary,
            income_tax,
            eobi,
            advance,
            total_deductions,
            net_salary,
            working_days,
            days_present,
            days_absent
        ) VALUES (
            v_payslip_number,
            v_employee.id,
            p_payroll_period_id,
            v_basic_salary,
            v_allowances,
            v_commission,
            v_overtime,
            v_gross_salary,
            v_income_tax,
            v_eobi,
            v_advance,
            v_total_deductions,
            v_net_salary,
            v_working_days,
            v_days_present,
            v_days_absent
        ) ON CONFLICT (payslip_number) DO UPDATE SET
            basic_salary = EXCLUDED.basic_salary,
            allowances = EXCLUDED.allowances,
            commission = EXCLUDED.commission,
            overtime = EXCLUDED.overtime,
            gross_salary = EXCLUDED.gross_salary,
            income_tax = EXCLUDED.income_tax,
            eobi = EXCLUDED.eobi,
            advance = EXCLUDED.advance,
            total_deductions = EXCLUDED.total_deductions,
            net_salary = EXCLUDED.net_salary,
            working_days = EXCLUDED.working_days,
            days_present = EXCLUDED.days_present,
            days_absent = EXCLUDED.days_absent;

        v_payslip_count := v_payslip_count + 1;
    END LOOP;

    -- Update period status
    UPDATE payroll_periods SET status = 'PROCESSED' WHERE id = p_payroll_period_id;

    RETURN json_build_object(
        'success', true,
        'message', 'Payroll processed successfully',
        'payslips_generated', v_payslip_count
    );
END;
$$;
