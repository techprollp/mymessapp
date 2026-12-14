import DOMPurify from 'dompurify';

export interface SvgTemplate {
  id: string;
  name: string;
  description: string;
  svg: string;
}

export function sanitizeSvg(rawSvg: string): string {
  return DOMPurify.sanitize(rawSvg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ['g', 'text', 'tspan', 'rect', 'circle', 'path', 'line', 'polygon', 'defs', 'linearGradient', 'stop'],
    ADD_ATTR: ['id', 'data-layer-name', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'width', 'height', 'd', 'viewBox', 'font-family', 'font-size', 'font-weight', 'text-anchor', 'opacity', 'transform', 'offset', 'stop-color', 'stop-opacity', 'gradientUnits', 'letter-spacing'],
  });
}

export const ROOM_308_SVG_TEMPLATES: SvgTemplate[] = [
  {
    id: 'weekly-menu-board',
    name: 'Weekly Menu Poster',
    description: 'Clean blue-and-white lunch and dinner card for Room 308 dining notice board.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" fill="none">
  <g id="layer-backdrop" data-layer-name="Blue &amp; White Backdrop">
    <rect x="0" y="0" width="640" height="480" rx="24" fill="#F8FAFC"/>
    <rect x="20" y="20" width="600" height="440" rx="18" fill="#FFFFFF" stroke="#BFDBFE" stroke-width="2"/>
  </g>
  <g id="layer-header-band" data-layer-name="Header Band">
    <rect x="20" y="20" width="600" height="108" rx="18" fill="#1D4ED8"/>
    <text x="52" y="68" font-family="Plus Jakarta Sans, sans-serif" font-size="26" font-weight="700" fill="#FFFFFF">ROOM 308 WEEKLY MENU</text>
    <text x="52" y="98" font-family="DM Sans, sans-serif" font-size="14" font-weight="500" fill="#DBEAFE">Fresh Lunch &amp; Dinner Schedule · Mess Cycle Active</text>
  </g>
  <g id="layer-lunch-card" data-layer-name="Lunch Feature Block">
    <rect x="44" y="156" width="262" height="196" rx="14" fill="#EFF6FF" stroke="#93C5FD" stroke-width="1.5"/>
    <text x="68" y="192" font-family="Plus Jakarta Sans, sans-serif" font-size="13" font-weight="700" fill="#1D4ED8">LUNCH SERVICE · 1:00 PM</text>
    <text x="68" y="232" font-family="Plus Jakarta Sans, sans-serif" font-size="22" font-weight="700" fill="#0F172A">Chicken Mandi &amp; Salad</text>
    <text x="68" y="264" font-family="DM Sans, sans-serif" font-size="14" font-weight="400" fill="#475569">Served with spiced tomato chutney</text>
    <text x="68" y="324" font-family="JetBrains Mono, monospace" font-size="14" font-weight="600" fill="#2563EB">Est. AED 15.00 / plate</text>
  </g>
  <g id="layer-dinner-card" data-layer-name="Dinner Feature Block">
    <rect x="334" y="156" width="262" height="196" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.5"/>
    <text x="358" y="192" font-family="Plus Jakarta Sans, sans-serif" font-size="13" font-weight="700" fill="#1E40AF">DINNER SERVICE · 8:30 PM</text>
    <text x="358" y="232" font-family="Plus Jakarta Sans, sans-serif" font-size="22" font-weight="700" fill="#0F172A">Dal Tadka &amp; Tandoori Roti</text>
    <text x="358" y="264" font-family="DM Sans, sans-serif" font-size="14" font-weight="400" fill="#475569">Fresh jeera rice &amp; cucumber raita</text>
    <text x="358" y="324" font-family="JetBrains Mono, monospace" font-size="14" font-weight="600" fill="#2563EB">Est. AED 12.00 / plate</text>
  </g>
  <g id="layer-footer-note" data-layer-name="Attendance Reminder">
    <rect x="44" y="376" width="552" height="56" rx="12" fill="#1E3A8A"/>
    <text x="68" y="409" font-family="DM Sans, sans-serif" font-size="14" font-weight="600" fill="#FFFFFF">Mark daily lunch &amp; dinner attendance before 10:00 AM to keep meal shares accurate.</text>
  </g>
</svg>`,
  },
  {
    id: 'cycle-settlement-notice',
    name: 'Cycle Settlement Flyer',
    description: 'Editable layered announcement card for billing cycle closing & dues.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" fill="none">
  <g id="layer-canvas" data-layer-name="Background Surface">
    <rect x="0" y="0" width="640" height="480" rx="24" fill="#EFF6FF"/>
    <rect x="28" y="28" width="584" height="424" rx="20" fill="#FFFFFF" stroke="#93C5FD" stroke-width="2"/>
  </g>
  <g id="layer-accent-crest" data-layer-name="Blue Emblem Crest">
    <circle cx="96" cy="96" r="34" fill="#2563EB"/>
    <text x="96" y="104" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="20" font-weight="800" fill="#FFFFFF">308</text>
  </g>
  <g id="layer-headline" data-layer-name="Notice Title">
    <text x="152" y="88" font-family="Plus Jakarta Sans, sans-serif" font-size="26" font-weight="700" fill="#0F172A">Mess Cycle Settlement Notice</text>
    <text x="152" y="116" font-family="DM Sans, sans-serif" font-size="15" font-weight="500" fill="#2563EB">Room 308 Administration · Cycle Start Day 10</text>
  </g>
  <g id="layer-divider" data-layer-name="Hairline Divider">
    <line x1="56" y1="154" x2="584" y2="154" stroke="#E2E8F0" stroke-width="2"/>
  </g>
  <g id="layer-details-box" data-layer-name="Settlement Details">
    <rect x="56" y="178" width="528" height="176" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.5"/>
    <text x="80" y="216" font-family="Plus Jakarta Sans, sans-serif" font-size="17" font-weight="700" fill="#1E3A8A">Please settle current cycle dues by the 12th</text>
    <text x="80" y="250" font-family="DM Sans, sans-serif" font-size="14" font-weight="400" fill="#334155">1. Verify your lunch &amp; dinner count inside the Member Portal.</text>
    <text x="80" y="280" font-family="DM Sans, sans-serif" font-size="14" font-weight="400" fill="#334155">2. Advance balances are automatically deducted from total due.</text>
    <text x="80" y="310" font-family="DM Sans, sans-serif" font-size="14" font-weight="400" fill="#334155">3. Unpaid balances carry forward cleanly into next cycle opening due.</text>
  </g>
  <g id="layer-badge-footer" data-layer-name="Currency &amp; Contact Footer">
    <rect x="56" y="376" width="528" height="48" rx="10" fill="#2563EB"/>
    <text x="320" y="406" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="14" font-weight="600" fill="#FFFFFF">ALL AMOUNTS IN AED · ROOM 308 MESS MANAGER</text>
  </g>
</svg>`,
  },
  {
    id: 'room-308-emblem',
    name: 'Room 308 App Emblem',
    description: 'Layered geometric app icon crest with customizable blue tones and monogram.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" fill="none">
  <g id="layer-bg-field" data-layer-name="Outer White Field">
    <rect x="0" y="0" width="640" height="480" rx="24" fill="#F8FAFC"/>
  </g>
  <g id="layer-icon-tile" data-layer-name="Royal Blue App Tile">
    <rect x="200" y="90" width="240" height="240" rx="56" fill="#2563EB"/>
    <rect x="212" y="102" width="216" height="216" rx="46" stroke="#93C5FD" stroke-width="2"/>
  </g>
  <g id="layer-cloche-dome" data-layer-name="Cloche Plate Graphic">
    <path d="M252 232C252 194.445 282.445 164 320 164C357.555 164 388 194.445 388 232H252Z" fill="#FFFFFF"/>
    <circle cx="320" cy="148" r="10" fill="#DBEAFE"/>
    <rect x="240" y="242" width="160" height="14" rx="7" fill="#FFFFFF"/>
  </g>
  <g id="layer-monogram" data-layer-name="Room Number Text">
    <text x="320" y="216" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="38" font-weight="800" fill="#1D4ED8">308</text>
  </g>
  <g id="layer-caption" data-layer-name="Brand Wordmark">
    <text x="320" y="382" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="24" font-weight="700" fill="#0F172A">Room 308 Mess Manager</text>
    <text x="320" y="410" text-anchor="middle" font-family="DM Sans, sans-serif" font-size="14" font-weight="500" fill="#2563EB">Shared Dining &amp; Cycle Accounting</text>
  </g>
</svg>`,
  },
];
