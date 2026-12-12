interface DimensionProps {
  title: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  dimension?: 'width' | 'depth' | 'left' | 'right';
}

export function DimensionInput({ title, value, onChange, min = 0, max = 192, dimension }: DimensionProps) {
  return <label className="dimension-field" data-dimension={dimension}>
    <span>{title}</span>
    <span className="dimension-input"><input type="number" min={min} max={max} step="any" value={value || ''} onChange={event => onChange(Number(event.target.value))} /><span aria-hidden="true">in</span></span>
  </label>;
}

