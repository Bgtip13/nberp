-- Patch 002: Lokalisasi Indonesia (NPWP, NIK, PPN, bank, tahun buku)
-- Aman dijalankan berulang. Jalankan di Supabase SQL Editor pada database yang SUDAH berisi tabel.

DO $$
BEGIN
  -- company_settings
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='company_settings' AND column_name='ntn') THEN
    ALTER TABLE public.company_settings RENAME COLUMN ntn TO npwp;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='company_settings' AND column_name='strn') THEN
    ALTER TABLE public.company_settings RENAME COLUMN strn TO pkp_number;
  END IF;
  ALTER TABLE public.company_settings ADD COLUMN IF NOT EXISTS is_pkp boolean DEFAULT true;
  ALTER TABLE public.company_settings ALTER COLUMN base_currency SET DEFAULT 'IDR';
  ALTER TABLE public.company_settings ALTER COLUMN fiscal_year_start_month SET DEFAULT 1;
  ALTER TABLE public.company_settings ALTER COLUMN gst_rate SET DEFAULT 11.0;
  ALTER TABLE public.company_settings ALTER COLUMN wht_goods_rate SET DEFAULT 1.5;
  ALTER TABLE public.company_settings ALTER COLUMN wht_services_rate SET DEFAULT 2.0;
  -- data yang sudah ada (bila masih bawaan Pakistan)
  UPDATE public.company_settings SET base_currency='IDR' WHERE base_currency='PKR';
  UPDATE public.company_settings SET gst_rate=11.0 WHERE gst_rate=18.0;
  UPDATE public.company_settings SET wht_goods_rate=1.5 WHERE wht_goods_rate=4.5;
  UPDATE public.company_settings SET wht_services_rate=2.0 WHERE wht_services_rate=10.0;

  -- customers
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='customers' AND column_name='cnic') THEN
    ALTER TABLE public.customers RENAME COLUMN cnic TO nik;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='customers' AND column_name='ntn') THEN
    ALTER TABLE public.customers RENAME COLUMN ntn TO npwp;
  END IF;
  -- vendors
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='vendors' AND column_name='ntn') THEN
    ALTER TABLE public.vendors RENAME COLUMN ntn TO npwp;
  END IF;
  -- employees
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='employees' AND column_name='cnic') THEN
    ALTER TABLE public.employees RENAME COLUMN cnic TO nik;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname='employees_cnic_key') THEN
    ALTER TABLE public.employees RENAME CONSTRAINT employees_cnic_key TO employees_nik_key;
  END IF;
  -- bank_accounts
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='bank_accounts' AND column_name='iban') THEN
    ALTER TABLE public.bank_accounts RENAME COLUMN iban TO swift_code;
  END IF;
  ALTER TABLE public.bank_accounts ADD COLUMN IF NOT EXISTS branch_name text;
END $$;

-- Helper tarif PPN efektif dari company_settings.gst_rate (default 11%)
CREATE OR REPLACE FUNCTION public.get_ppn_rate() RETURNS numeric
    LANGUAGE sql STABLE
    AS $$ SELECT COALESCE((SELECT gst_rate FROM public.company_settings ORDER BY created_at LIMIT 1), 11.0) / 100.0 $$;

CREATE OR REPLACE FUNCTION public.auto_create_vendor_bill_from_grn() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_bill_number TEXT;
    v_last_bill_number TEXT;
    v_next_number INTEGER;
    v_subtotal NUMERIC;
    v_tax_amount NUMERIC;
    v_total_amount NUMERIC;
    v_vendor_bill_id UUID;
    v_grn_item RECORD;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM goods_receipt_items WHERE grn_id = NEW.id) THEN
        RETURN NEW;
    END IF;

    IF EXISTS (SELECT 1 FROM vendor_bills WHERE grn_id = NEW.id) THEN
        RETURN NEW;
    END IF;

    SELECT bill_number INTO v_last_bill_number
    FROM vendor_bills ORDER BY created_at DESC LIMIT 1;

    IF v_last_bill_number IS NULL THEN
        v_bill_number := 'VB-0001';
    ELSE
        v_next_number := CAST(SPLIT_PART(v_last_bill_number, '-', 2) AS INTEGER) + 1;
        v_bill_number := 'VB-' || LPAD(v_next_number::TEXT, 4, '0');
    END IF;

    -- Fix: Handle 0 as NULL/Not Set
    IF COALESCE(NEW.subtotal, 0) > 0 THEN
        v_subtotal := NEW.subtotal;
    ELSE
        v_subtotal := COALESCE(NEW.total_amount, 0);
    END IF;

    v_tax_amount := ROUND(v_subtotal * public.get_ppn_rate());
    v_total_amount := v_subtotal + v_tax_amount;

    INSERT INTO vendor_bills (
        bill_number, vendor_id, grn_id, bill_date, due_date,
        subtotal, tax_amount, total_amount,
        status, payment_status, created_by, approved_by
    ) VALUES (
        v_bill_number, NEW.vendor_id, NEW.id, NEW.receipt_date,
        NEW.receipt_date + INTERVAL '30 days',
        v_subtotal, v_tax_amount, v_total_amount,
        'approved', 'unpaid', NEW.received_by, NEW.received_by
    )
    RETURNING id INTO v_vendor_bill_id;

    FOR v_grn_item IN 
        SELECT product_id, quantity_received, unit_cost
        FROM goods_receipt_items WHERE grn_id = NEW.id
    LOOP
        INSERT INTO vendor_bill_items (
            bill_id, product_id, quantity, unit_price, tax_percentage
        ) VALUES (
            v_vendor_bill_id, v_grn_item.product_id, v_grn_item.quantity_received,
            v_grn_item.unit_cost, 18
        );
    END LOOP;

    BEGIN
        PERFORM post_vendor_bill(v_vendor_bill_id);
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'GL posting failed: %', SQLERRM;
    END;

    RAISE NOTICE '✅ Auto-created vendor bill % from GRN %', v_bill_number, NEW.grn_number;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_balance_sheet(p_as_of_date date) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_result json;
    v_cash numeric := 0;
    v_bank numeric := 0;
    v_ar numeric := 0;
    v_inventory numeric := 0;
    v_other_current numeric := 0;
    v_fixed_gross numeric := 0;
    v_depreciation numeric := 0;
    v_ap numeric := 0;
    v_tax_payable numeric := 0;
    v_other_current_liab numeric := 0;
    v_long_term_liab numeric := 0;
    v_capital numeric := 0;
    v_retained_earnings numeric := 0;
    v_current_year_profit numeric := 0;
    v_fy_start date;
BEGIN
    -- Fix: Use is_closed = false and order by start_date DESC to find current FY
    SELECT start_date INTO v_fy_start
    FROM fiscal_years
    WHERE is_closed = false
    ORDER BY start_date DESC
    LIMIT 1;
    
    IF v_fy_start IS NULL THEN
        -- Tahun buku Indonesia umumnya 1 Januari - 31 Desember
        v_fy_start := (extract(year from p_as_of_date) || '-01-01')::date;
    END IF;

    -- Cash (1010)
    SELECT COALESCE(
        SUM(coa.opening_balance + jel.debit_amount - jel.credit_amount), 
        0
    ) INTO v_cash
    FROM chart_of_accounts coa
    LEFT JOIN journal_entry_lines jel ON jel.account_id = coa.id
    LEFT JOIN journal_entries je ON je.id = jel.journal_entry_id 
        AND je.status = 'posted' 
        AND je.journal_date <= p_as_of_date
    WHERE coa.account_code = '1010';

    -- Bank (1020-1099)
    SELECT COALESCE(
        SUM(coa.opening_balance + jel.debit_amount - jel.credit_amount), 
        0
    ) INTO v_bank
    FROM chart_of_accounts coa
    LEFT JOIN journal_entry_lines jel ON jel.account_id = coa.id
    LEFT JOIN journal_entries je ON je.id = jel.journal_entry_id 
        AND je.status = 'posted' 
        AND je.journal_date <= p_as_of_date
    WHERE coa.account_code >= '1020' AND coa.account_code < '1100';

    -- Accounts Receivable (1100-1199)
    SELECT COALESCE(
        SUM(coa.opening_balance + jel.debit_amount - jel.credit_amount), 
        0
    ) INTO v_ar
    FROM chart_of_accounts coa
    LEFT JOIN journal_entry_lines jel ON jel.account_id = coa.id
    LEFT JOIN journal_entries je ON je.id = jel.journal_entry_id 
        AND je.status = 'posted' 
        AND je.journal_date <= p_as_of_date
    WHERE coa.account_code >= '1100' AND coa.account_code < '1200';

    -- Inventory (1200-1299)
    SELECT COALESCE(
        SUM(coa.opening_balance + jel.debit_amount - jel.credit_amount), 
        0
    ) INTO v_inventory
    FROM chart_of_accounts coa
    LEFT JOIN journal_entry_lines jel ON jel.account_id = coa.id
    LEFT JOIN journal_entries je ON je.id = jel.journal_entry_id 
        AND je.status = 'posted' 
        AND je.journal_date <= p_as_of_date
    WHERE coa.account_code >= '1200' AND coa.account_code < '1300';

    -- Other Current Assets (1300-1499)
    SELECT COALESCE(
        SUM(coa.opening_balance + jel.debit_amount - jel.credit_amount), 
        0
    ) INTO v_other_current
    FROM chart_of_accounts coa
    LEFT JOIN journal_entry_lines jel ON jel.account_id = coa.id
    LEFT JOIN journal_entries je ON je.id = jel.journal_entry_id 
        AND je.status = 'posted' 
        AND je.journal_date <= p_as_of_date
    WHERE coa.account_code >= '1300' AND coa.account_code < '1500';

    -- Fixed Assets Gross (1500-1599, excluding depreciation)
    SELECT COALESCE(
        SUM(coa.opening_balance + jel.debit_amount - jel.credit_amount), 
        0
    ) INTO v_fixed_gross
    FROM chart_of_accounts coa
    LEFT JOIN journal_entry_lines jel ON jel.account_id = coa.id
    LEFT JOIN journal_entries je ON je.id = jel.journal_entry_id 
        AND je.status = 'posted' 
        AND je.journal_date <= p_as_of_date
    WHERE coa.account_code >= '1500' AND coa.account_code < '1600';

    -- Accumulated Depreciation (1600-1699)
    SELECT COALESCE(
        SUM(coa.opening_balance + jel.credit_amount - jel.debit_amount), 
        0
    ) INTO v_depreciation
    FROM chart_of_accounts coa
    LEFT JOIN journal_entry_lines jel ON jel.account_id = coa.id
    LEFT JOIN journal_entries je ON je.id = jel.journal_entry_id 
        AND je.status = 'posted' 
        AND je.journal_date <= p_as_of_date
    WHERE coa.account_code >= '1600' AND coa.account_code < '1700';

    -- Accounts Payable (2010-2099)
    SELECT COALESCE(
        SUM(coa.opening_balance + jel.credit_amount - jel.debit_amount), 
        0
    ) INTO v_ap
    FROM chart_of_accounts coa
    LEFT JOIN journal_entry_lines jel ON jel.account_id = coa.id
    LEFT JOIN journal_entries je ON je.id = jel.journal_entry_id 
        AND je.status = 'posted' 
        AND je.journal_date <= p_as_of_date
    WHERE coa.account_code >= '2010' AND coa.account_code < '2100';

    -- Tax Payable (2100-2199)
    SELECT COALESCE(
        SUM(coa.opening_balance + jel.credit_amount - jel.debit_amount), 
        0
    ) INTO v_tax_payable
    FROM chart_of_accounts coa
    LEFT JOIN journal_entry_lines jel ON jel.account_id = coa.id
    LEFT JOIN journal_entries je ON je.id = jel.journal_entry_id 
        AND je.status = 'posted' 
        AND je.journal_date <= p_as_of_date
    WHERE coa.account_code >= '2100' AND coa.account_code < '2200';

    -- Other Current Liabilities (2200-2499)
    SELECT COALESCE(
        SUM(coa.opening_balance + jel.credit_amount - jel.debit_amount), 
        0
    ) INTO v_other_current_liab
    FROM chart_of_accounts coa
    LEFT JOIN journal_entry_lines jel ON jel.account_id = coa.id
    LEFT JOIN journal_entries je ON je.id = jel.journal_entry_id 
        AND je.status = 'posted' 
        AND je.journal_date <= p_as_of_date
    WHERE coa.account_code >= '2200' AND coa.account_code < '2500';

    -- Long-term Liabilities (2500-2999)
    SELECT COALESCE(
        SUM(coa.opening_balance + jel.credit_amount - jel.debit_amount), 
        0
    ) INTO v_long_term_liab
    FROM chart_of_accounts coa
    LEFT JOIN journal_entry_lines jel ON jel.account_id = coa.id
    LEFT JOIN journal_entries je ON je.id = jel.journal_entry_id 
        AND je.status = 'posted' 
        AND je.journal_date <= p_as_of_date
    WHERE coa.account_code >= '2500' AND coa.account_code < '3000';

    -- Capital (3000-3099)
    SELECT COALESCE(
        SUM(coa.opening_balance + jel.credit_amount - jel.debit_amount), 
        0
    ) INTO v_capital
    FROM chart_of_accounts coa
    LEFT JOIN journal_entry_lines jel ON jel.account_id = coa.id
    LEFT JOIN journal_entries je ON je.id = jel.journal_entry_id 
        AND je.status = 'posted' 
        AND je.journal_date <= p_as_of_date
    WHERE coa.account_code >= '3000' AND coa.account_code < '3100';

    -- Retained Earnings (3100)
    SELECT COALESCE(
        SUM(coa.opening_balance + jel.credit_amount - jel.debit_amount), 
        0
    ) INTO v_retained_earnings
    FROM chart_of_accounts coa
    LEFT JOIN journal_entry_lines jel ON jel.account_id = coa.id
    LEFT JOIN journal_entries je ON je.id = jel.journal_entry_id 
        AND je.status = 'posted' 
        AND je.journal_date < v_fy_start
    WHERE coa.account_code = '3100';

    -- Current Year Profit (from P&L)
    -- Fix: Use explicit table alias to avoid ambiguity with v_result variable
    SELECT (sub_res.res->>'netProfit')::numeric INTO v_current_year_profit
    FROM (SELECT get_profit_loss_statement(v_fy_start, p_as_of_date) as res) sub_res;

    -- Build JSON result
    BEGIN
        DECLARE
            v_total_current_assets numeric;
            v_net_fixed_assets numeric;
            v_total_assets numeric;
            v_total_current_liab numeric;
            v_total_liab numeric;
            v_total_equity numeric;
        BEGIN
            v_total_current_assets := v_cash + v_bank + v_ar + v_inventory + v_other_current;
            v_net_fixed_assets := v_fixed_gross - v_depreciation;
            v_total_assets := v_total_current_assets + v_net_fixed_assets;
            
            v_total_current_liab := v_ap + v_tax_payable + v_other_current_liab;
            v_total_liab := v_total_current_liab + v_long_term_liab;
            v_total_equity := v_capital + v_retained_earnings + v_current_year_profit;

            v_result := json_build_object(
                'assets', json_build_object(
                    'currentAssets', json_build_object(
                        'cash', v_cash,
                        'bank', v_bank,
                        'accountsReceivable', v_ar,
                        'inventory', v_inventory,
                        'other', v_other_current,
                        'total', v_total_current_assets
                    ),
                    'fixedAssets', json_build_object(
                        'grossValue', v_fixed_gross,
                        'depreciation', v_depreciation,
                        'netValue', v_net_fixed_assets
                    ),
                    'totalAssets', v_total_assets
                ),
                'liabilities', json_build_object(
                    'currentLiabilities', json_build_object(
                        'accountsPayable', v_ap,
                        'taxPayable', v_tax_payable,
                        'other', v_other_current_liab,
                        'total', v_total_current_liab
                    ),
                    'longTermLiabilities', v_long_term_liab,
                    'totalLiabilities', v_total_liab
                ),
                'equity', json_build_object(
                    'capital', v_capital,
                    'retainedEarnings', v_retained_earnings,
                    'currentYearProfit', v_current_year_profit,
                    'totalEquity', v_total_equity
                ),
                'totalLiabilitiesEquity', v_total_liab + v_total_equity
            );
        END;
    END;

    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.trigger_vendor_bill_on_items() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_bill_number TEXT;
    v_last_bill_number TEXT;
    v_next_number INTEGER;
    v_subtotal NUMERIC;
    v_tax_amount NUMERIC;
    v_total_amount NUMERIC;
    v_vendor_bill_id UUID;
    v_grn RECORD;
    v_grn_item RECORD;
BEGIN
    IF EXISTS (SELECT 1 FROM vendor_bills WHERE grn_id = NEW.grn_id) THEN
        RETURN NEW;
    END IF;

    SELECT * INTO v_grn FROM goods_receipts WHERE id = NEW.grn_id;
    IF v_grn IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT bill_number INTO v_last_bill_number
    FROM vendor_bills ORDER BY created_at DESC LIMIT 1;

    IF v_last_bill_number IS NULL THEN
        v_bill_number := 'VB-0001';
    ELSE
        v_next_number := CAST(SPLIT_PART(v_last_bill_number, '-', 2) AS INTEGER) + 1;
        v_bill_number := 'VB-' || LPAD(v_next_number::TEXT, 4, '0');
    END IF;

    -- Fix: Handle 0 as NULL/Not Set
    IF COALESCE(v_grn.subtotal, 0) > 0 THEN
        v_subtotal := v_grn.subtotal;
    ELSE
        v_subtotal := COALESCE(v_grn.total_amount, 0);
    END IF;

    v_tax_amount := ROUND(v_subtotal * public.get_ppn_rate());
    v_total_amount := v_subtotal + v_tax_amount;

    INSERT INTO vendor_bills (
        bill_number, vendor_id, grn_id, bill_date, due_date,
        subtotal, tax_amount, total_amount,
        status, payment_status, created_by, approved_by
    ) VALUES (
        v_bill_number, v_grn.vendor_id, v_grn.id, v_grn.receipt_date,
        v_grn.receipt_date + INTERVAL '30 days',
        v_subtotal, v_tax_amount, v_total_amount,
        'approved', 'unpaid', v_grn.received_by, v_grn.received_by
    )
    RETURNING id INTO v_vendor_bill_id;

    FOR v_grn_item IN 
        SELECT product_id, quantity_received, unit_cost
        FROM goods_receipt_items WHERE grn_id = NEW.grn_id
    LOOP
        INSERT INTO vendor_bill_items (
            bill_id, product_id, quantity, unit_price, tax_percentage
        ) VALUES (
            v_vendor_bill_id, v_grn_item.product_id, v_grn_item.quantity_received,
            v_grn_item.unit_cost, 18
        );
    END LOOP;

    BEGIN
        PERFORM post_vendor_bill(v_vendor_bill_id);
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'GL posting failed: %', SQLERRM;
    END;

    RAISE NOTICE '✅ Auto-created vendor bill % from GRN %', v_bill_number, v_grn.grn_number;
    RETURN NEW;
END;
$$;
