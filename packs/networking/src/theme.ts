// Networking pack colour language. Keep these consistent across EVERY video:
// a viewer learns "green ring = IP header" once and it must never change meaning.
export const LAYER = {
  physical: "#9aa7bd",
  ethernet: "#5aa9ff", // L2 frame header
  ip: "#4be3a6", // L3 packet header
  transport: "#ffb84d", // L4 TCP/UDP/ICMP header
  app: "#c792ff", // L7 application data
};

export const CABLE = {
  cat6Blue: "#2a5fb8",
  yellow: "#d8b23a",
  grey: "#8a9099",
  red: "#b8403a",
  fiberAqua: "#3fc6c9",
  fiberYellow: "#e0c341",
};

export const SIGNAL = "#3ccaff";
export const LINK_LED = "#35ff9a";
