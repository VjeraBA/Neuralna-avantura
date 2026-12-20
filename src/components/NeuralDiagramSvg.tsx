import { useMemo } from 'react';

export interface DiagramLayerProps {
  inputActivations: number[];
  hiddenActivations: number[];
  outputActivations: number[];
  inputLabels?: string[];
  hiddenLabels?: string[];
  outputLabels?: string[];
  weightsIH: number[][]; // [hidden][input]
  weightsHO: number[][]; // [output][hidden]
  showWeights?: boolean;
  isAnimating?: boolean;
  reducedMotion?: boolean;
  selectedNeuron?: { layer: 'input' | 'hidden' | 'output'; index: number } | null;
  onSelectNeuron?: (layer: 'input' | 'hidden' | 'output', index: number) => void;
  height?: number;
}

function lerpColor(t: number, rgbA: [number, number, number], rgbB: [number, number, number]): string {
  const c = Math.max(0, Math.min(1, t));
  const r = Math.round(rgbA[0] + (rgbB[0] - rgbA[0]) * c);
  const g = Math.round(rgbA[1] + (rgbB[1] - rgbA[1]) * c);
  const b = Math.round(rgbA[2] + (rgbB[2] - rgbA[2]) * c);
  return `rgb(${r}, ${g}, ${b})`;
}

export function NeuralDiagramSvg({
  inputActivations,
  hiddenActivations,
  outputActivations,
  inputLabels,
  hiddenLabels,
  outputLabels,
  weightsIH,
  weightsHO,
  showWeights = true,
  isAnimating = true,
  reducedMotion = false,
  selectedNeuron,
  onSelectNeuron,
  height = 290,
}: DiagramLayerProps) {
  const width = 640;
  const xIn = 108;
  const xHid = 320;
  const xOut = 532;

  const layout = useMemo(() => {
    const padTop = 64;
    const padBottom = 56;
    const usable = Math.max(90, height - padTop - padBottom);
    const place = (count: number, x: number) =>
      Array.from({ length: count }, (_, idx) => {
        if (count === 1) return { x, y: padTop + usable / 2 };
        return { x, y: padTop + (idx / (count - 1)) * usable };
      });
    return {
      inputs: place(inputActivations.length, xIn),
      hiddens: place(hiddenActivations.length, xHid),
      outputs: place(outputActivations.length, xOut),
    };
  }, [height, inputActivations.length, hiddenActivations.length, outputActivations.length]);

  const animateFlow = isAnimating && !reducedMotion;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto max-w-full select-none"
        role="img"
        aria-label="Interaktivni dijagram umjetne neuronske mreže s aktivacijama i težinama veza"
      >
        {/* Subtle layer column bands */}
        <rect x="44" y="32" width="128" height={height - 40} rx="14" fill="rgba(34,211,238,0.045)" stroke="rgba(34,211,238,0.16)" />
        <rect x="256" y="32" width="128" height={height - 40} rx="14" fill="rgba(139,92,246,0.045)" stroke="rgba(139,92,246,0.16)" />
        <rect x="468" y="32" width="128" height={height - 40} rx="14" fill="rgba(16,185,129,0.045)" stroke="rgba(16,185,129,0.16)" />

        {/* Layer headings */}
        <text x={xIn} y="20" textAnchor="middle" fill="#67e8f9" fontSize="12" fontWeight="600">
          Ulazni sloj
        </text>
        <text x={xHid} y="20" textAnchor="middle" fill="#c4b5fd" fontSize="12" fontWeight="600">
          Skriveni sloj
        </text>
        <text x={xOut} y="20" textAnchor="middle" fill="#6ee7b7" fontSize="12" fontWeight="600">
          Izlazni sloj
        </text>

        {/* Connections Input -> Hidden */}
        {layout.hiddens.map((hp, h) =>
          layout.inputs.map((ip, i) => {
            const w = weightsIH[h]?.[i] ?? 0;
            const absW = Math.min(1, Math.abs(w) / 3.5);
            const isPos = w >= 0;
            const strokeColor = isPos ? '#22d3ee' : '#f43f5e';
            const strokeW = 1.4 + absW * 3.8;
            const opacity = 0.25 + absW * 0.65;
            const mx = (ip.x + hp.x) / 2;
            const my = (ip.y + hp.y) / 2 - (h % 2 === 0 ? 4 : -4);
            const d = `M ${ip.x + 22} ${ip.y} Q ${mx} ${my} ${hp.x - 22} ${hp.y}`;
            const labelT = i === h ? 0.5 : 0.34;
            const lx = ip.x + (hp.x - ip.x) * labelT;
            const ly = ip.y + (hp.y - ip.y) * labelT;
            return (
              <g key={`ih-${h}-${i}`}>
                <path
                  d={d}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={strokeW}
                  strokeOpacity={opacity}
                />
                {animateFlow && Math.abs(w) > 0.08 && (
                  <path
                    d={d}
                    fill="none"
                    stroke={isPos ? '#cffafe' : '#fecdd3'}
                    strokeWidth={Math.max(1.2, strokeW * 0.42)}
                    strokeDasharray="6 22"
                    className="animate-signal-flow"
                  />
                )}
                {showWeights && hiddenActivations.length <= 4 && (
                  <g transform={`translate(${lx}, ${ly})`}>
                    <rect x="-18" y="-9" width="36" height="17" rx="5" fill="#071026" stroke={strokeColor} strokeOpacity="0.55" />
                    <text x="0" y="3.5" textAnchor="middle" fill={isPos ? '#67e8f9' : '#fda4af'} fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                      {w >= 0 ? `+${w.toFixed(1)}` : w.toFixed(1)}
                    </text>
                  </g>
                )}
              </g>
            );
          })
        )}

        {/* Connections Hidden -> Output */}
        {layout.outputs.map((op, o) =>
          layout.hiddens.map((hp, h) => {
            const w = weightsHO[o]?.[h] ?? 0;
            const absW = Math.min(1, Math.abs(w) / 3.5);
            const isPos = w >= 0;
            const strokeColor = isPos ? '#22d3ee' : '#f43f5e';
            const strokeW = 1.6 + absW * 4.2;
            const opacity = 0.28 + absW * 0.68;
            const mx = (hp.x + op.x) / 2;
            const my = (hp.y + op.y) / 2;
            const d = `M ${hp.x + 22} ${hp.y} Q ${mx} ${my} ${op.x - 24} ${op.y}`;
            return (
              <g key={`ho-${o}-${h}`}>
                <path
                  d={d}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={strokeW}
                  strokeOpacity={opacity}
                />
                {animateFlow && Math.abs(w) > 0.08 && (
                  <path
                    d={d}
                    fill="none"
                    stroke={isPos ? '#cffafe' : '#fecdd3'}
                    strokeWidth={Math.max(1.3, strokeW * 0.42)}
                    strokeDasharray="6 22"
                    className="animate-signal-flow"
                  />
                )}
                {showWeights && hiddenActivations.length <= 5 && (
                  <g transform={`translate(${(hp.x * 0.55 + op.x * 0.45)}, ${(hp.y * 0.55 + op.y * 0.45)})`}>
                    <rect x="-18" y="-9" width="36" height="17" rx="5" fill="#071026" stroke={strokeColor} strokeOpacity="0.45" />
                    <text x="0" y="3.5" textAnchor="middle" fill={isPos ? '#67e8f9' : '#fda4af'} fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                      {w >= 0 ? `+${w.toFixed(1)}` : w.toFixed(1)}
                    </text>
                  </g>
                )}
              </g>
            );
          })
        )}

        {/* Input neurons */}
        {layout.inputs.map((p, i) => {
          const act = inputActivations[i] ?? 0;
          const fill = lerpColor(act, [15, 23, 42], [14, 165, 233]);
          const isSelected = selectedNeuron?.layer === 'input' && selectedNeuron.index === i;
          return (
            <g
              key={`in-${i}`}
              transform={`translate(${p.x}, ${p.y})`}
              onClick={() => onSelectNeuron?.('input', i)}
              style={{ cursor: onSelectNeuron ? 'pointer' : 'default' }}
              role={onSelectNeuron ? 'button' : undefined}
              aria-label={`Ulazni neuron ${i + 1}, vrijednost ${act.toFixed(2)}`}
            >
              {isSelected && <circle r="29" fill="none" stroke="#67e8f9" strokeWidth="2.5" />}
              <circle r="22" fill={fill} stroke="#22d3ee" strokeWidth="2" />
              <text y="4" textAnchor="middle" fill="#f8fafc" fontSize="11.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                {act.toFixed(2)}
              </text>
              {inputLabels?.[i] && (
                <text y="36" textAnchor="middle" fill="#cbd5e1" fontSize="10.5">
                  {inputLabels[i]}
                </text>
              )}
            </g>
          );
        })}

        {/* Hidden neurons */}
        {layout.hiddens.map((p, h) => {
          const act = hiddenActivations[h] ?? 0;
          const fill = lerpColor(act, [15, 23, 42], [124, 58, 237]);
          const isSelected = selectedNeuron?.layer === 'hidden' && selectedNeuron.index === h;
          return (
            <g
              key={`hid-${h}`}
              transform={`translate(${p.x}, ${p.y})`}
              onClick={() => onSelectNeuron?.('hidden', h)}
              style={{ cursor: onSelectNeuron ? 'pointer' : 'default' }}
              role={onSelectNeuron ? 'button' : undefined}
              aria-label={`Skriveni neuron ${h + 1}, aktivacija ${act.toFixed(2)}`}
            >
              {isSelected && <circle r="28" fill="none" stroke="#c4b5fd" strokeWidth="2.5" />}
              <circle r="21" fill={fill} stroke="#a78bfa" strokeWidth="2" />
              <text y="4" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                {act.toFixed(2)}
              </text>
              {hiddenLabels?.[h] && (
                <text y="35" textAnchor="middle" fill="#cbd5e1" fontSize="10">
                  {hiddenLabels[h]}
                </text>
              )}
            </g>
          );
        })}

        {/* Output neurons */}
        {layout.outputs.map((p, o) => {
          const act = outputActivations[o] ?? 0;
          const fill = lerpColor(act, [15, 23, 42], [16, 185, 129]);
          const isSelected = selectedNeuron?.layer === 'output' && selectedNeuron.index === o;
          return (
            <g
              key={`out-${o}`}
              transform={`translate(${p.x}, ${p.y})`}
              onClick={() => onSelectNeuron?.('output', o)}
              style={{ cursor: onSelectNeuron ? 'pointer' : 'default' }}
              role={onSelectNeuron ? 'button' : undefined}
              aria-label={`Izlazni neuron ${o + 1}, aktivacija ${act.toFixed(2)}`}
            >
              {isSelected && <circle r="31" fill="none" stroke="#6ee7b7" strokeWidth="2.5" />}
              <circle r="24" fill={fill} stroke="#34d399" strokeWidth="2.4" />
              <text y="4" textAnchor="middle" fill="#f8fafc" fontSize="12" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                {(act * 100).toFixed(0)}%
              </text>
              {outputLabels?.[o] && (
                <text y="39" textAnchor="middle" fill="#e2e8f0" fontSize="10.5" fontWeight="500">
                  {outputLabels[o]}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
