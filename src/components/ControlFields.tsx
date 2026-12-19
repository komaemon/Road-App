import React, { useEffect, useState } from 'react';

interface SliderNumberFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  hint?: string;
  onChange: (value: number) => void;
}

export const SliderNumberField: React.FC<SliderNumberFieldProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  hint,
  onChange,
}) => {
  const decimals = step < 0.05 ? 2 : step < 1 ? 1 : 0;
  const format = (n: number) => (decimals > 0 ? n.toFixed(decimals) : String(Math.round(n)));
  const [draft, setDraft] = useState<string>(() => format(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(format(value));
    }
  }, [value, focused, decimals]);

  const commit = (raw: string) => {
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(max, Math.max(min, parsed));
      onChange(clamped);
      setDraft(format(clamped));
    } else {
      setDraft(format(value));
    }
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="text-xs font-medium text-slate-200">{label}</span>
          {hint && <span className="ml-1.5 text-[11px] text-slate-400">{hint}</span>}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={draft}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              commit(draft);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                (e.target as HTMLInputElement).blur();
              }
            }}
            onChange={(e) => {
              setDraft(e.target.value);
              const parsed = Number(e.target.value);
              if (e.target.value !== '' && e.target.value !== '-' && Number.isFinite(parsed)) {
                onChange(Math.min(max, Math.max(min, parsed)));
              }
            }}
            className="num-clean font-mono-num w-16 rounded-md bg-white/8 px-2 py-1 text-right text-xs text-slate-100 border border-white/10 focus:border-amber-400/80 focus:outline-none"
          />
          {unit && <span className="w-7 text-[11px] text-slate-400 font-mono-num">{unit}</span>}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="road-slider"
      />
    </div>
  );
};

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  description?: string;
}

export const ToggleRow: React.FC<ToggleRowProps> = ({ label, checked, onChange, description }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex w-full min-h-[40px] items-center justify-between gap-3 py-1 text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 rounded-md"
  >
    <div className="min-w-0">
      <div className="text-xs font-medium text-slate-200">{label}</div>
      {description && <div className="text-[11px] text-slate-400">{description}</div>}
    </div>
    <span
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 ${
        checked ? 'bg-amber-500' : 'bg-white/15'
      }`}
    >
      <span
        className={`inline-block h-4.5 w-4.5 transform rounded-full bg-[#111418] shadow transition-transform duration-150 ${
          checked ? 'translate-x-[22px]' : 'translate-x-[3px]'
        }`}
      />
    </span>
  </button>
);

interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string | number> {
  label?: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <div className="space-y-1.5">
      {label && <div className="text-xs font-medium text-slate-200">{label}</div>}
      <div className="grid gap-1 rounded-lg bg-white/6 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              onClick={() => onChange(opt.value)}
              className={`min-h-[34px] rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap truncate transition-colors duration-150 ${
                active
                  ? 'bg-amber-500 text-[#111418] font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-white/8'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface ColorRowProps {
  label: string;
  value: string;
  presets: string[];
  onChange: (color: string) => void;
}

export const ColorRow: React.FC<ColorRowProps> = ({ label, value, presets, onChange }) => (
  <div className="flex items-center justify-between gap-2 py-1">
    <span className="text-xs font-medium text-slate-200">{label}</span>
    <div className="flex items-center gap-1.5">
      {presets.map((swatch) => {
        const active = value.toLowerCase() === swatch.toLowerCase();
        return (
          <button
            key={swatch}
            type="button"
            onClick={() => onChange(swatch)}
            aria-label={`Color ${swatch}`}
            className={`h-6 w-6 rounded-full border transition-transform ${
              active ? 'border-amber-400 scale-110 ring-1 ring-amber-400/60' : 'border-white/25'
            }`}
            style={{ backgroundColor: swatch }}
          />
        );
      })}
      <label className="relative flex h-6 w-7 cursor-pointer items-center justify-center rounded-md border border-white/20 bg-white/8 overflow-hidden">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
        <span className="h-3.5 w-3.5 rounded-sm" style={{ backgroundColor: value }} />
      </label>
    </div>
  </div>
);

export const SectionHeader: React.FC<{ title: string }> = ({ title }) => (
  <h3 className="pt-3 pb-1 text-[11px] font-semibold tracking-wider text-slate-400 border-t border-white/10 first:border-t-0 first:pt-0">
    {title}
  </h3>
);
