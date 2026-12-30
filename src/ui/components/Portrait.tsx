import { cx } from './Lino';

/** The four gardeners: hats, shadows and lantern-lit eyes. One for each seat at the table. */
const HATS = [
  // A wide straw hat.
  <g key="straw">
    <path d="M22 96Q24 70 50 69T78 96z" fill="var(--night)" /><path d="M37 74L50 92 63 74 58 70H42z" fill="var(--cream)" /><path d="M46 80l4-4 4 4-2 14h-4z" fill="var(--rosehip-deep)" />
    <path d="M32 44Q30 70 50 73T68 44z" fill="var(--night)" />
    <path d="M6 46Q28 33 50 33T94 46Q78 56 50 55T6 46z" fill="#ecc97f" stroke="var(--night)" strokeWidth="3" /><path d="M28 39Q28 13 50 13T72 39Q50 47 28 39z" fill="#ecc97f" stroke="var(--night)" strokeWidth="3" />
    <path d="M28 33Q50 42 72 33V40Q50 48 28 40z" fill="var(--rosehip-deep)" /><path d="M14 46l10-4M22 50l9-4M80 50l-8-4M88 46l-10-4M38 17l-2 10M48 15v9M58 16l3 9" stroke="var(--night)" strokeWidth="1.8" strokeLinecap="round" />
    <Eyes y={60} />
  </g>,
  // A beekeeper's veil.
  <g key="veil">
    <path d="M18 96Q20 74 50 73T82 96z" fill="var(--cream)" stroke="var(--night)" strokeWidth="3" /><path d="M50 78V96" stroke="var(--night)" strokeWidth="2.4" />
    <path d="M26 38H74L79 74Q50 86 21 74z" fill="#22413d" stroke="var(--night)" strokeWidth="3" />
    <path d="M30 40l-3 36M38 40l-2 39M46 40l-1 41M54 40l1 41M62 40l2 39M70 40l3 36M25 50H75M24 60H76M23 70H77" stroke="var(--cream)" strokeOpacity=".32" strokeWidth="1.3" />
    <path d="M12 38Q28 30 50 30T88 38Q72 46 50 46T12 38z" fill="var(--cream)" stroke="var(--night)" strokeWidth="3" /><path d="M31 33Q31 15 50 15T69 33Q50 39 31 33z" fill="var(--cream)" stroke="var(--night)" strokeWidth="3" />
    <path d="M31 28Q50 36 69 28V34Q50 41 31 34z" fill="var(--compost)" />
    <Eyes y={58} />
  </g>,
  // A hood pinned with a leaf.
  <g key="hood">
    <path d="M14 96Q16 72 34 64H66Q84 72 86 96z" fill="#2f5750" stroke="var(--night)" strokeWidth="3" />
    <path d="M50 8Q78 22 77 52Q76 72 50 78Q24 72 23 52Q22 22 50 8z" fill="#3f7a6d" stroke="var(--night)" strokeWidth="3" /><path d="M50 27Q67 36 66 54Q64 68 50 72Q36 68 34 54Q33 36 50 27z" fill="var(--night)" />
    <path d="M30 34l5 6M27 46l6 4M68 32l-4 6M74 45l-6 4M50 12v9M42 16l3 8M59 16l-3 8" stroke="var(--cream)" strokeOpacity=".55" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M50 74Q62 74 65 88Q51 88 50 74zM50 74Q38 74 35 88Q49 88 50 74z" fill="var(--lantern)" stroke="var(--night)" strokeWidth="2" />
    <Eyes y={53} />
  </g>,
  // A flowerpot, upside down, still in use.
  <g key="pot">
    <path d="M20 96Q22 74 50 72T80 96z" fill="var(--night)" /><path d="M32 78L30 96M68 78L70 96" stroke="var(--compost)" strokeWidth="6" />
    <path d="M32 46Q31 72 50 75T68 46z" fill="var(--night)" />
    <path d="M33 22H67L74 44H26z" fill="#cf7f55" stroke="var(--night)" strokeWidth="3" /><path d="M21 42H79V53H21z" fill="#dd9168" stroke="var(--night)" strokeWidth="3" />
    <path d="M40 27l-2 11M47 27v6M27 48H40M46 48H52" stroke="var(--cream)" strokeOpacity=".6" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M50 22Q50 14 48 9" stroke="var(--night)" strokeWidth="4" fill="none" /><path d="M49 13Q56 1 68 5Q63 17 49 13zM48 12Q42 1 31 4Q35 15 48 12z" fill="#8fc77a" stroke="var(--night)" strokeWidth="2.4" />
    <Eyes y={62} />
  </g>,
];

function Eyes({ y }: { y: number }) {
  return (
    <g fill="var(--lantern)">
      <path d={`M37 ${y}q6-6 11 1q-6 5-11-1z`} /><path d={`M63 ${y}q-6-6-11 1q6 5 11-1z`} />
    </g>
  );
}

/** A gardener in a riveted frame. The frame takes the team's ink. */
export function Portrait({ seat, className }: { seat: number; className?: string }) {
  const rivets = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ((i * 45 + 22.5) * Math.PI) / 180);
  return (
    <svg className={cx('portrait', className)} viewBox="0 0 120 120" aria-hidden="true">
      <defs><clipPath id={`bust-${seat}`}><path d="M60 14L93 26L106 59L95 93L61 106L26 94L14 60L27 27z" /></clipPath></defs>
      <path d="M59 1L89 7L112 31L119 61L110 91L88 113L60 119L30 112L8 89L1 59L9 29L31 7z" fill="var(--night-deep)" />
      <path d="M60 5L87 11L108 33L114 60L106 88L86 109L60 114L32 108L12 87L6 60L13 32L33 11z" fill="var(--ink)" />
      <path d="M33 11L13 32L6 60L12 87L32 108L38 100L21 82L16 60L22 37L38 20z" fill="#fff" fillOpacity=".3" />
      <path d="M60 13L94 25L107 59L96 94L61 107L25 95L13 60L26 26z" fill="var(--night-deep)" />
      <g clipPath={`url(#bust-${seat})`}>
        <rect width="120" height="120" fill="var(--ink)" /><path d="M10 120L60 40L-10 60zM60 120L78 30L30 0zM130 110L84 40L100 0z" fill="var(--night)" fillOpacity=".2" />
        <g transform="translate(10 14)">{HATS[seat % 4]}</g>
      </g>
      {rivets.map((a) => <circle key={a} cx={60 + 50.5 * Math.cos(a)} cy={60 + 50.5 * Math.sin(a)} r="3" fill="var(--night)" />)}
    </svg>
  );
}
