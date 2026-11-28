import React from "react";
import { useCurrentFrame } from "remotion";
import { fade } from "../anim";
import { fonts, theme, type } from "../theme";

/** Small kicker + title in the top-left corner (section tag). */
export const TitleTag: React.FC<{ kicker?: string; title: string; timing?: [number, number, number?, number?] }> = ({ kicker, title, timing = [4, 16] }) => {
  const frame = useCurrentFrame();
  const opacity = fade(frame, timing[0], timing[1], timing[2], timing[3]);
  return (
    <div style={{ position: "absolute", left: 72, top: 60, opacity, fontFamily: fonts.sans, color: theme.text }}>
      {kicker && <div style={{ fontSize: type.kicker, letterSpacing: 4, color: theme.kicker, fontWeight: 600 }}>{kicker}</div>}
      <div style={{ fontSize: type.title, fontWeight: 700, marginTop: 6 }}>{title}</div>
    </div>
  );
};
