import type { GardenPlantKind } from "@open-sunsama/types";

/** A small code-native garden: the central plant changes with growth and moisture. */
export function PlantScene({
  kind = "flower",
  progress = 0.35,
  moisture = 100,
  label = "Little garden",
}: {
  kind?: GardenPlantKind;
  progress?: number;
  moisture?: number;
  label?: string;
}) {
  const leaf = moisture < 35 ? "#a9b66a" : "#82bf8d",
    dark = moisture < 35 ? "#7c965d" : "#4c9877";
  const grown = progress >= 0.5,
    bloom = progress >= 0.8;
  return (
    <svg
      viewBox="0 0 640 350"
      role="img"
      aria-label={label}
      className="mx-auto w-full max-w-2xl"
    >
      <ellipse
        cx="320"
        cy="170"
        rx="192"
        ry="150"
        fill="#ccebdc"
        opacity=".3"
      />
      <circle cx="484" cy="62" r="26" fill="#ffe4a3" />
      <circle cx="476" cy="56" r="3" fill="#c29a61" />
      <circle cx="491" cy="56" r="3" fill="#c29a61" />
      <path
        d="M479 66q6 6 12 0"
        fill="none"
        stroke="#c29a61"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <g fill="#fff" opacity=".65">
        <path d="M91 85c-14-23 15-40 29-21 15-30 52-14 46 10 26-4 31 28 8 28h-66c-18 0-26-9-17-17Z" />
        <path d="M417 113c-10-17 11-29 21-15 11-22 38-10 33 7 19-3 23 20 6 20h-48c-13 0-19-6-12-12Z" />
      </g>
      <path
        d="M30 290Q134 230 255 280Q360 222 613 284L640 350H0Z"
        fill="#b9dec2"
        opacity=".45"
      />
      <ellipse
        cx="320"
        cy="300"
        rx="127"
        ry="20"
        fill="#51816b"
        opacity=".13"
      />
      <g transform="translate(95 244)">
        <path
          d="M0 53q-7-51 20-67M0 53q9-26 35-21"
          stroke="#6b9e82"
          strokeWidth="6"
          fill="none"
          strokeLinecap="round"
        />
        <ellipse
          cx="16"
          cy="0"
          rx="10"
          ry="23"
          fill="#97c7a4"
          transform="rotate(28 16 0)"
        />
        <ellipse
          cx="28"
          cy="31"
          rx="20"
          ry="9"
          fill="#82b899"
          transform="rotate(-24 28 31)"
        />
      </g>
      <g transform="translate(531 267)">
        <path d="M0 32V-8" stroke="#7aa68a" strokeWidth="4" />
        <ellipse
          cx="-9"
          cy="14"
          rx="13"
          ry="6"
          fill="#91bea0"
          transform="rotate(30 -9 14)"
        />
        <circle cy="-9" r="13" fill="#edd0df" />
        <circle cy="-9" r="5" fill="#ffe8ae" />
      </g>
      {kind === "bonsai" && grown ? (
        <g>
          <path
            d="M318 260q-27-42 10-73t-2-73M319 201q-33-18-56-32M325 178q44-14 53-40"
            fill="none"
            stroke="#a97d68"
            strokeWidth="16"
            strokeLinecap="round"
          />
          <ellipse cx="275" cy="146" rx="54" ry="32" fill={dark} />
          <ellipse cx="367" cy="123" rx="60" ry="35" fill={leaf} />
          <ellipse cx="310" cy="99" rx="60" ry="35" fill={leaf} />
        </g>
      ) : kind === "fruit" && grown ? (
        <g>
          <path
            d="M320 260V143m0 52-35-28m35 10 29-26"
            fill="none"
            stroke="#a97d68"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <path
            d="M243 166c-30-40 0-77 25-72 8-47 76-56 97-17 43-10 74 35 48 67 22 50-33 73-63 52-47 29-89 12-107-30Z"
            fill={leaf}
          />
          {bloom && (
            <g fill="#e5a094">
              <circle cx="275" cy="136" r="12" />
              <circle cx="355" cy="107" r="12" />
              <circle cx="378" cy="161" r="12" />
            </g>
          )}
        </g>
      ) : (
        <g>
          <path
            d={grown ? "M320 263Q337 199 319 132" : "M320 264Q313 229 321 205"}
            fill="none"
            stroke={dark}
            strokeWidth="9"
            strokeLinecap="round"
          />
          <ellipse
            cx="294"
            cy={grown ? 205 : 228}
            rx={grown ? 33 : 23}
            ry="13"
            fill={leaf}
            transform={`rotate(27 294 ${grown ? 205 : 228})`}
          />
          <ellipse
            cx="344"
            cy={grown ? 177 : 211}
            rx={grown ? 34 : 25}
            ry="14"
            fill={leaf}
            transform={`rotate(-27 344 ${grown ? 177 : 211})`}
          />
          {grown && (
            <g transform="translate(319 119)">
              {[0, 60, 120, 180, 240, 300].map((angle) => (
                <ellipse
                  key={angle}
                  cx="0"
                  cy="-22"
                  rx="13"
                  ry="24"
                  fill={bloom ? "#efb9d0" : "#cee7a8"}
                  transform={`rotate(${angle})`}
                />
              ))}
              <circle r="19" fill="#ffe5a0" />
              <circle cx="-6" cy="-2" r="2" fill="#8b7561" />
              <circle cx="6" cy="-2" r="2" fill="#8b7561" />
              <path
                d="M-5 6q5 5 10 0"
                stroke="#8b7561"
                strokeWidth="2"
                fill="none"
                strokeLinecap="round"
              />
            </g>
          )}
        </g>
      )}
      <path d="M268 258h104l-14 55q-36 15-76 0Z" fill="#d3b7c8" />
      <path d="M266 257q53 10 108 0v14q-53 10-108 0Z" fill="#ead1df" />
      <ellipse cx="320" cy="258" rx="50" ry="7" fill="#8f776e" />
      <circle cx="305" cy="290" r="3" fill="#806b7d" />
      <circle cx="335" cy="290" r="3" fill="#806b7d" />
      <path
        d={moisture < 35 ? "M314 304q6-6 12 0" : "M314 300q6 7 12 0"}
        stroke="#806b7d"
        strokeWidth="2.5"
        fill="none"
        strokeLinecap="round"
      />
      <ellipse cx="293" cy="298" rx="6" ry="3" fill="#e9a8b9" opacity=".7" />
      <ellipse cx="347" cy="298" rx="6" ry="3" fill="#e9a8b9" opacity=".7" />
      <g fill="#f7e8bb">
        <path d="m205 180 4 9 10 2-8 6 1 10-8-6-9 4 3-10-6-7 10-1Z" />
        <circle cx="423" cy="233" r="4" />
        <circle cx="229" cy="285" r="3" />
      </g>
    </svg>
  );
}
