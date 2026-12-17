// The three keepers, drawn here as plain SVG. CSS changes the face with the mood.

const face = (body, eyes, extra = "") => `
<svg viewBox="0 0 200 190" aria-hidden="true">
    ${body}
    <g class="eyes">${eyes}</g>
    <g class="brows" stroke="#2b1b17" stroke-width="5" stroke-linecap="round">
        <path class="brow-left" d="M62 52 L90 52"/><path class="brow-right" d="M110 52 L138 52"/>
    </g>
    ${extra}
    <g fill="none" stroke="#2b1b17" stroke-width="5" stroke-linecap="round">
        <path class="mouth neutral" d="M86 128 L114 128"/>
        <path class="mouth happy" d="M82 122 Q100 142 118 122"/>
        <path class="mouth cross" d="M82 134 Q100 116 118 134"/>
    </g>
    <ellipse class="mouth talk" cx="100" cy="129" rx="11" ry="9" fill="#2b1b17"/>
</svg>`;

const eye = (x, size = 9) =>
    `<circle cx="${x}" cy="84" r="${size}" fill="#2b1b17"/><circle cx="${x + 3}" cy="81" r="3" fill="#fff"/>`;

export const ART = {
    owl: face(
        `<path d="M40 60 L48 14 L76 42 Z M160 60 L152 14 L124 42 Z" fill="#8a6a54"/>
         <ellipse cx="100" cy="112" rx="72" ry="78" fill="#9b7a62"/>
         <circle cx="76" cy="84" r="27" fill="#f3e3c3"/><circle cx="124" cy="84" r="27" fill="#f3e3c3"/>`,
        eye(78) + eye(122),
        `<path d="M92 98 L108 98 L100 116 Z" fill="#e8a33d"/>
         <g fill="none" stroke="#e8c27a" stroke-width="3"><circle cx="76" cy="84" r="27"/><circle cx="124" cy="84" r="27"/></g>`,
    ),
    badger: face(
        `<circle cx="44" cy="46" r="22" fill="#3a3238"/><circle cx="156" cy="46" r="22" fill="#3a3238"/>
         <ellipse cx="100" cy="108" rx="70" ry="74" fill="#f2eee8"/>
         <path d="M52 48 Q78 44 86 90 Q84 120 62 126 Q38 92 52 48 Z M148 48 Q122 44 114 90 Q116 120 138 126 Q162 92 148 48 Z" fill="#57505a"/>`,
        `<circle cx="76" cy="84" r="13" fill="#fff"/><circle cx="124" cy="84" r="13" fill="#fff"/>${eye(77, 8)}${eye(123, 8)}`,
        `<ellipse cx="100" cy="108" rx="13" ry="9" fill="#2b1b17"/>
         <path d="M60 170 Q100 150 140 170 L148 190 L52 190 Z" fill="#c4573f"/>`,
    ),
    frog: face(
        `<circle cx="66" cy="56" r="30" fill="#6aa563"/><circle cx="134" cy="56" r="30" fill="#6aa563"/>
         <ellipse cx="100" cy="118" rx="76" ry="66" fill="#77b66f"/>
         <circle cx="76" cy="84" r="19" fill="#fdf8ea"/><circle cx="124" cy="84" r="19" fill="#fdf8ea"/>`,
        eye(78, 10) + eye(122, 10),
        `<circle cx="56" cy="118" r="9" fill="#e98f7a" opacity=".6"/><circle cx="144" cy="118" r="9" fill="#e98f7a" opacity=".6"/>
         <path d="M58 168 Q100 186 142 168" fill="none" stroke="#d8a13a" stroke-width="12" stroke-linecap="round"/>`,
    ),
};
