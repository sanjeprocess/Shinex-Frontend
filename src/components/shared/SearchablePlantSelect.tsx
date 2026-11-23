import React, { useEffect, useMemo, useRef, useState } from 'react'

type PlantOption = { code: string; name?: string }

// Plant / customer picker that searches by plant code or plant name
export default function SearchablePlantSelect({
  value,
  onChange,
  plants,
  placeholder = 'Search plant by code or name...',
  className = '',
  error,
  disabled = false
}: {
  value?: string | null
  onChange: (plantCode: string, plant?: PlantOption) => void
  plants: PlantOption[]
  placeholder?: string
  className?: string
  error?: string
  disabled?: boolean
}) {
  const [q, setQ] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const selectedPlant = useMemo(() => {
    const key = (value || '').trim().toUpperCase()
    return key ? (plants || []).find(p => (p.code || '').trim().toUpperCase() === key) || null : null
  }, [plants, value])

  const label = (p: PlantOption) => `${p.code} / ${p.name || ''}`

  useEffect(() => {
    if (selectedPlant) {
      setQ(label(selectedPlant))
    } else if (!value) {
      setQ('')
    }
  }, [selectedPlant, value])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
        if (selectedPlant) setQ(label(selectedPlant))
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [selectedPlant])

  const filtered = useMemo(() => {
    const lower = q.trim().toLowerCase()
    if (!lower || (selectedPlant && q === label(selectedPlant))) return plants || []
    return (plants || []).filter(p =>
      (p.code || '').toLowerCase().includes(lower) || (p.name || '').toLowerCase().includes(lower))
  }, [plants, q, selectedPlant])

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative">
        <input
          type="text"
          disabled={disabled}
          value={q}
          onFocus={() => {
            if (!disabled) setIsOpen(true)
          }}
          onChange={e => {
            setQ(e.target.value)
            setIsOpen(true)
            if (!e.target.value.trim()) {
              onChange('')
            }
          }}
          placeholder={placeholder}
          className={`w-full form-input pr-8 text-sm ${error ? 'border-red-500 bg-red-50' : ''} ${disabled ? 'bg-slate-100 cursor-not-allowed' : ''}`}
        />
        {value && !disabled && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setQ('')
              onChange('')
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-sm font-bold"
            title="Clear selection"
          >
            ×
          </button>
        )}
      </div>

      {isOpen && !disabled && (
        <div className="absolute z-50 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-3 text-xs text-slate-500 text-center">
              No plants matching <span className="font-medium text-slate-700">"{q}"</span>
            </div>
          ) : (
            filtered.map(p => {
              const isSelected = selectedPlant?.code === p.code
              return (
                <div
                  key={p.code}
                  onClick={() => {
                    onChange(p.code, p)
                    setQ(label(p))
                    setIsOpen(false)
                  }}
                  className={`px-3 py-2 cursor-pointer transition flex items-center gap-2 hover:bg-emerald-50 ${isSelected ? 'bg-emerald-50/70 border-l-4 border-[#2F6F5E]' : ''}`}
                >
                  <span className="mono-numeric font-semibold text-xs text-[#2F6F5E] bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                    {p.code}
                  </span>
                  <span className="font-medium text-sm text-slate-800 truncate">{p.name}</span>
                </div>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
