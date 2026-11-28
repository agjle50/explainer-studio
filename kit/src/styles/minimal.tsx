import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { clamp, ease } from "../anim";
import { styleFonts } from "../fonts";

/**
 * Style "minimalistic-graphics" — black & white hairline steps rise, one white dot hops up them,
 * gets an orbit + spark burst at the top, with one quiet line of text. Port of
 * claude-animation-skills /minimalistic-graphics (MIT) as a frame-driven Remotion component.
 */
const POP = styleFonts.poppins();

export const StepsClimb: React.FC<{ lines: [string, string?]; steps?: number; light?: boolean; start?: number; stepFrames?: number; labels?: string[] }> = ({
  lines,
  steps = 7,
  light = false,
  start = 4,
  stepFrames = 10,
  labels = [],
}) => {
  const frame = useCurrentFrame() - start;
  const { width: W, height: H, fps } = useVideoConfig();
  const bg = light ? "#fff" : "#000";
  const fg = light ? "#111" : "#f4f4f4";
  const soft = light ? "#555" : "#bdbdbd";
  const N = steps;
  const LX = W * (W > H ? 0.25 : 0.127);
  const RX = W * (W > H ? 0.75 : 0.79);
  const BOT = H * (W > H ? 0.86 : 0.645);
  const TOPMOST = H * (W > H ? 0.3 : 0.27);
  const BW = Math.min(W * 0.06, ((RX - LX) / N) * 0.77);
  const pitch = (RX - LX - BW) / (N - 1);
  const BX = Array.from({ length: N }, (_, k) => LX + BW / 2 + k * pitch);
  const TOP = Array.from({ length: N }, (_, k) => BOT - k * ((BOT - TOPMOST) / (N - 1)));
  const R = Math.min(31, BW * 0.27);
  const sec = (f: number) => f / fps;
  const t = sec(frame);
  const STEP = stepFrames / fps;
  // bar k rises at tb(k)
  const tb = (k: number) => (k === 0 ? 0.18 : 0.42 + STEP * (k - 1));
  const barY = (k: number) => interpolate(t, [tb(k), tb(k) + 0.3], [H + 40, TOP[k]], { ...clamp, easing: ease.out3 });
  // ball: hop k happens at th = tb(k) + 0.2 (k ≥ 1)
  let bx = BX[0],
    by = TOP[0] - R,
    sx = 1,
    sy = 1;
  const ballScale = t < 0.16 ? interpolate(t, [0, 0.16], [0, 2.1], clamp) : interpolate(t, [0.16, 0.42], [2.1, 1], { ...clamp, easing: ease.inOut3 });
  for (let k = 1; k < N; k++) {
    const th = tb(k) + 0.2;
    if (t >= th) {
      const u = Math.min(1, (t - th) / 0.3);
      const y0 = TOP[k - 1] - R,
        y1 = TOP[k] - R,
        peak = Math.min(y0, y1) - H * 0.06;
      bx = BX[k - 1] + (BX[k] - BX[k - 1]) * u;
      by = u < 0.5 ? y0 + (peak - y0) * ease.out3(u * 2) : peak + (y1 - peak) * ease.in(u * 2 - 1 > 0 ? (u * 2 - 1) ** (1 / 3) : 0);
      const land = t - (th + 0.3);
      if (land >= 0 && land < 0.23) {
        const q = land < 0.05 ? land / 0.05 : 1 - (land - 0.05) / 0.18;
        sx = 1 + 0.22 * q;
        sy = 1 - 0.26 * q;
      }
    }
  }
  const TP = 0.42 + STEP * (N - 2) + 0.58;
  const dp = t - TP;
  const orbitDraw = interpolate(dp, [0.05, 0.6], [0, 1], { ...clamp, easing: ease.inOut3 });
  const OX = BX[N - 1],
    OY = TOP[N - 1] - R;
  const lineIdx = dp >= 0 && lines[1] ? 1 : 0;
  return (
    <AbsoluteFill style={{ background: bg }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: H * (W > H ? 0.12 : 0.123),
          textAlign: "center",
          fontFamily: POP,
          fontWeight: 400,
          fontSize: W > H ? 48 : 44,
          color: fg,
          opacity: interpolate(t, [0, 0.3], [0, 1], clamp),
        }}
      >
        {lines[lineIdx]}
      </div>
      <svg width={W} height={H} style={{ position: "absolute" }}>
        <g opacity={dp > 0 ? interpolate(dp, [0.1, 0.6], [1, 0.32], clamp) : 1}>
          {BX.map((x, k) => (
            <g key={k}>
              <rect x={x - BW / 2} y={barY(k)} width={BW} height={H} fill="none" stroke={fg} strokeWidth={2} />
              {labels[k] && t > tb(k) + 0.2 && (
                <text x={x} y={barY(k) + 34} textAnchor="middle" fontFamily={POP} fontSize={20} fill={soft}>
                  {labels[k]}
                </text>
              )}
            </g>
          ))}
        </g>
        {/* orbit + ring at the payoff */}
        {dp > 0 && (
          <g transform={`rotate(${-90 + dp * 25} ${OX} ${OY})`}>
            <circle cx={OX} cy={OY} r={R * 3} fill="none" stroke={fg} strokeWidth={2} strokeDasharray={`${2 * Math.PI * R * 3 * orbitDraw} 9999`} />
            <ellipse
              cx={OX}
              cy={OY}
              rx={R * 5.2}
              ry={R * 1.8}
              fill="none"
              stroke={soft}
              strokeWidth={1.5}
              strokeDasharray={`${2 * Math.PI * R * 3.8 * orbitDraw} 9999`}
            />
          </g>
        )}
        {dp > 0 &&
          Array.from({ length: 22 }, (_, i) => {
            const a = (i / 22) * Math.PI * 2 + (i % 2) * 0.12;
            const d = (H * 0.1 + (i % 4) * H * 0.018) * ease.out3(Math.min(1, dp / 0.5));
            return (
              <circle
                key={i}
                cx={OX + Math.cos(a) * d}
                cy={OY + Math.sin(a) * d}
                r={i % 3 ? 4 : 6}
                fill={fg}
                opacity={interpolate(dp, [0, 0.5, 1], [0, 1, i % 3 ? 0.35 : 0.8], clamp)}
              />
            );
          })}
        {dp > 0 && (
          <circle
            cx={OX}
            cy={OY}
            r={R * (1 + 3.2 * ease.out3(Math.min(1, dp / 0.6)))}
            fill="none"
            stroke={fg}
            strokeWidth={2}
            opacity={interpolate(dp, [0, 0.6], [0.9, 0], clamp)}
          />
        )}
        {t > 0 && <ellipse cx={bx} cy={by + R - R * sy} rx={R * ballScale * sx} ry={R * ballScale * sy} fill={fg} />}
      </svg>
    </AbsoluteFill>
  );
};
