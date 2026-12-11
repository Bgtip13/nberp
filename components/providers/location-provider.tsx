'use client'

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { useAuth } from './auth-provider'

interface LocationContextType {
    currentLocationId: string | null // '' = semua lokasi
    setCurrentLocationId: (locationId: string) => void
    currentLocation: { location_id: string; location_name: string; location_code: string } | null
    allowedLocations: { location_id: string; location_name: string; location_code: string }[]
    allowedLocationIds: string[] // Helper for filtering
    validateLocationAccess: (locationId: string) => boolean
    loading: boolean
}

const LocationContext = createContext<LocationContextType | undefined>(undefined)

export function LocationProvider({ children }: { children: ReactNode }) {
    const { allowedLocations, hasLocationAccess, isAdmin, loading: authLoading } = useAuth()
    const [currentLocationId, setCurrentLocationIdState] = useState<string | null>(null)
    const [loading, setLoading] = useState(true)

    // Satu gudang bawaan: selalu pilih lokasi aktif pertama. Nilai lama di localStorage
    // (mis. "" = semua lokasi) diabaikan agar tidak ada form yang tertahan tanpa lokasi.
    useEffect(() => {
        if (authLoading) return

        if (allowedLocations.length > 0) {
            const id = allowedLocations[0].location_id
            setCurrentLocationIdState(id)
            localStorage.setItem('currentLocationId', id)
        } else {
            setCurrentLocationIdState(null)
        }

        setLoading(false)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [allowedLocations, authLoading])

    const setCurrentLocationId = (locationId: string) => {
        // '' = semua lokasi yang boleh diakses user
        if (locationId !== '' && !hasLocationAccess(locationId) && !isAdmin()) {
            console.error('Akses ditolak ke lokasi:', locationId)
            return
        }

        setCurrentLocationIdState(locationId)
        localStorage.setItem('currentLocationId', locationId)
    }

    const validateLocationAccess = (locationId: string): boolean => {
        return hasLocationAccess(locationId) || isAdmin()
    }

    const currentLocation = allowedLocations.find(l => l.location_id === currentLocationId) || null
    const allowedLocationIds = allowedLocations.map(l => l.location_id)

    const value = {
        currentLocationId,
        setCurrentLocationId,
        currentLocation,
        allowedLocations,
        allowedLocationIds,
        validateLocationAccess,
        loading: loading || authLoading
    }

    return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>
}

export function useLocation() {
    const context = useContext(LocationContext)
    if (context === undefined) {
        throw new Error('useLocation must be used within a LocationProvider')
    }
    return context
}

// Hook for components that require a location to be selected
export function useRequireLocation() {
    const context = useLocation()

    if (!context.currentLocationId && !context.loading) {
        throw new Error('Belum ada lokasi dipilih. Silakan pilih lokasi untuk melanjutkan.')
    }

    return context
}

// Hook for validating location access
export function useLocationAccess(locationId: string | null | undefined) {
    const { validateLocationAccess, loading } = useLocation()

    if (!locationId) {
        return { hasAccess: false, loading }
    }

    return {
        hasAccess: validateLocationAccess(locationId),
        loading
    }
}
