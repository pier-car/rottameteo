const paths = {
  arrow: "M4 12h16m-7-7 7 7-7 7",
  swap: "M3 8h17l-4-4M21 16H4l4 4",
  pin: "M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 1 1 15 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  calendar: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M8 14h.1m3.9 0h.1m3.9 0h.1M8 17h.1m3.9 0h.1",
  down: "m6 9 6 6 6-6",
  user: "M4 21a8 7 0 0 1 16 0M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  menu: "M3 5h18M3 12h18M3 19h18",
  close: "M5 5l14 14M19 5 5 19",
  wave: "M2 6q2.5 2.5 5 0t5 0 5 0 5 0M2 12q2.5 2.5 5 0t5 0 5 0 5 0M2 18q2.5 2.5 5 0t5 0 5 0 5 0",
  wind: "M2 8h9a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M4 16h10a3 3 0 1 1-3 3",
  clock: "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM12 6v6l4 2",
  boat: "m3 17 2 3h14l3-3ZM12 2v12H3ZM15 6v8h6Z",
  ship: "M5 13V6h14v7M9 6V3h6v3m-10 12-2-5 9-4 9 4-2 5M12 9v8M2 21q2.5 2 5 0t5 0 5 0 5 0",
  route: "M5 9a3 3 0 1 0 0-6 3 3 0 1 0 0 6Zm14 12a3 3 0 1 0 0-6 3 3 0 1 0 0 6ZM8 6h9a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h9",
  locate: "M12 2v4m0 12v4M2 12h4m12 0h4M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  check: "m5 12 4 4L19 6",
};

export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="brand">
      <svg aria-hidden="true" width="44" height="40" viewBox="0 0 44 40">
        <path d="M10 19a12 12 0 1 1 24 0q-6-4-12 0t-12 0" fill="#ffb663"/>
        <g fill="none" stroke="#52d9e3" strokeWidth="3.3" strokeLinecap="round">
          <path d="M3 24q5-4 12 0t14 0q6-4 12-1"/>
          <path d="M5 31q4-3 10 0t14 0q5-3 10-1"/>
        </g>
      </svg>
      Bollettino di Rotta
    </span>
  );
}
