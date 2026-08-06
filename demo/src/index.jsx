import React from 'react';
import {
  AbsoluteFill,
  Composition,
  Easing,
  interpolate,
  registerRoot,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

const C = {
  ink: '#d9e3f0',
  muted: '#8fa0b5',
  faint: '#66788f',
  canvas: '#0e1724',
  chrome: '#131f2e',
  chrome2: '#19283a',
  panel: '#172638',
  panelRaised: '#1b2d42',
  border: '#2b4058',
  blue: '#66b5ff',
  blueStrong: '#2f87d8',
  cyan: '#68d6d0',
  green: '#5bd29a',
  amber: '#e5b760',
  coral: '#ec8c84',
  violet: '#a99af7',
};

const FONT = 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

const NAV = [
  'Basic Settings',
  'Classification',
  'View Graphs',
  'View Details',
  'Transfer Rates',
  'Bandwidth Limiter',
];

const WAN_ROWS = [
  { name: 'wan_vivo', profile: 'Tomato HTB (ten classes)', upload: '48,000', download: '300,000', color: C.cyan },
  { name: 'wan_tim', profile: 'Layered CAKE', upload: '35,000', download: '250,000', color: C.blue },
  { name: 'wan_str', profile: 'CAKE best effort', upload: '20,000', download: '100,000', color: C.violet },
];

const CLASS_ROWS = [
  { name: 'Realtime', up: '25%', down: '25%', color: C.coral },
  { name: 'Interactive', up: '20%', down: '20%', color: C.amber },
  { name: 'Streaming', up: '20%', down: '25%', color: C.violet },
  { name: 'Best Effort', up: '25%', down: '20%', color: C.blue },
  { name: 'Bulk', up: '10%', down: '10%', color: C.faint },
];

const LIMITER_ROWS = [
  { address: '192.168.1.10', label: 'media-room', down: '40,000', up: '8,000', priority: 'High', color: C.cyan },
  { address: '192.168.1.20-30', label: 'guest range', down: '20,000', up: '4,000', priority: 'Normal', color: C.amber },
  { address: 'a4:83:e7:12:4c:91', label: 'work-laptop', down: '80,000', up: '15,000', priority: 'Higher', color: C.violet },
];

const panel = {
  background: C.panel,
  border: `1px solid ${C.border}`,
  borderRadius: 8,
  boxShadow: '0 10px 28px rgba(0, 0, 0, .12)',
};

function fadeIn(frame, delay = 0, distance = 10) {
  const progress = spring({
    frame: Math.max(0, frame - delay),
    fps: 12,
    config: { damping: 18, stiffness: 100, mass: 0.6 },
  });
  return {
    opacity: progress,
    transform: `translateY(${interpolate(progress, [0, 1], [distance, 0])}px)`,
  };
}

function BrandMark() {
  return (
    <div style={{
      width: 27,
      height: 27,
      borderRadius: 7,
      background: 'linear-gradient(145deg, #73c9ff, #317bc5)',
      display: 'grid',
      placeItems: 'center',
      color: '#09223b',
      fontWeight: 900,
      fontSize: 15,
      boxShadow: '0 0 20px rgba(72, 163, 240, .35)',
    }}>O</div>
  );
}

function Header({ frame }) {
  const pulse = 0.78 + Math.sin(frame / 9) * 0.12;
  return (
    <div style={{
      height: 66,
      display: 'flex',
      alignItems: 'center',
      padding: '0 26px',
      background: C.chrome,
      borderBottom: `1px solid ${C.border}`,
      position: 'absolute',
      inset: '0 0 auto 0',
      zIndex: 5,
    }}>
      <BrandMark />
      <div style={{ marginLeft: 12, lineHeight: 1.12 }}>
        <div style={{ color: C.ink, fontSize: 16, fontWeight: 750, letterSpacing: '-.02em' }}>OpenWrt</div>
        <div style={{ color: C.faint, fontSize: 10, letterSpacing: '.08em', textTransform: 'uppercase' }}>LuCI 25.12</div>
      </div>
      <div style={{ width: 1, height: 25, background: C.border, margin: '0 24px' }} />
      <div style={{ color: C.muted, fontSize: 12 }}>Network</div>
      <div style={{ color: C.faint, fontSize: 12, margin: '0 9px' }}>/</div>
      <div style={{ color: C.ink, fontSize: 12, fontWeight: 650 }}>Tomato QoS</div>
      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 15 }}>
        <div style={{ color: C.faint, fontSize: 11 }}>OpenWrt router</div>
        <div style={{
          display: 'flex',
          gap: 7,
          alignItems: 'center',
          padding: '7px 11px',
          borderRadius: 20,
          background: 'rgba(91, 210, 154, .09)',
          border: '1px solid rgba(91, 210, 154, .26)',
          color: C.green,
          fontSize: 11,
          fontWeight: 700,
        }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: C.green, opacity: pulse, boxShadow: `0 0 8px ${C.green}` }} />
          Service active
        </div>
        <div style={{ color: C.muted, fontSize: 17 }}>⋮</div>
      </div>
    </div>
  );
}

function Sidebar({ active }) {
  return (
    <aside style={{
      position: 'absolute',
      top: 66,
      bottom: 0,
      left: 0,
      width: 215,
      padding: '26px 14px',
      background: C.chrome,
      borderRight: `1px solid ${C.border}`,
      zIndex: 4,
    }}>
      <div style={{ color: C.faint, fontSize: 10, fontWeight: 800, letterSpacing: '.13em', padding: '0 12px 12px', textTransform: 'uppercase' }}>
        Tomato QoS
      </div>
      {NAV.map((label) => {
        const selected = label === active;
        return (
          <div key={label} style={{
            display: 'flex',
            alignItems: 'center',
            minHeight: 36,
            padding: '0 12px',
            marginBottom: 3,
            borderRadius: 6,
            background: selected ? 'linear-gradient(90deg, rgba(67, 151, 222, .22), rgba(67, 151, 222, .06))' : 'transparent',
            border: selected ? '1px solid rgba(102, 181, 255, .28)' : '1px solid transparent',
            color: selected ? C.blue : C.muted,
            fontSize: 12,
            fontWeight: selected ? 700 : 500,
          }}>
            <span style={{
              width: 5,
              height: 5,
              borderRadius: '50%',
              marginRight: 11,
              background: selected ? C.blue : C.faint,
              boxShadow: selected ? `0 0 8px ${C.blue}` : 'none',
            }} />
            {label}
            {selected && <span style={{ marginLeft: 'auto', color: C.blue, fontSize: 16, lineHeight: 0 }}>›</span>}
          </div>
        );
      })}
      <div style={{ height: 1, background: C.border, margin: '21px 10px 18px' }} />
      <div style={{ padding: '0 12px', color: C.faint, fontSize: 10, lineHeight: 1.55 }}>
        <div style={{ color: C.muted, fontWeight: 700, marginBottom: 5 }}>DATA PLANE</div>
        Main QoS owns the shaping root. Mode changes are explicit and transactional.
      </div>
    </aside>
  );
}

function StatusBanner({ children, tone = 'green' }) {
  const accent = tone === 'amber' ? C.amber : C.green;
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      minHeight: 42,
      padding: '0 14px',
      borderLeft: `3px solid ${accent}`,
      background: tone === 'amber' ? 'rgba(229, 183, 96, .08)' : 'rgba(91, 210, 154, .07)',
      borderTop: `1px solid ${accent}33`,
      borderRight: `1px solid ${accent}33`,
      borderBottom: `1px solid ${accent}33`,
      borderRadius: '0 6px 6px 0',
      color: C.ink,
      fontSize: 12,
    }}>
      <span style={{ width: 7, height: 7, borderRadius: '50%', background: accent, boxShadow: `0 0 9px ${accent}` }} />
      {children}
    </div>
  );
}

function Page({ kicker, title, description, children, right, zoom = 1 }) {
  const zoomStyle = zoom === 1 ? {} : {
    width: `${100 / zoom}%`,
    height: `${100 / zoom}%`,
    transform: `scale(${zoom})`,
    transformOrigin: 'top left',
  };
  return (
    <div style={{ ...zoomStyle, padding: '26px 30px 30px', height: zoom === 1 ? '100%' : `${100 / zoom}%`, boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 18 }}>
        <div>
          <div style={{ color: C.blue, fontSize: 10, fontWeight: 800, letterSpacing: '.13em', marginBottom: 7 }}>{kicker}</div>
          <h1 style={{ margin: 0, color: C.ink, fontSize: 24, lineHeight: 1.1, letterSpacing: '-.035em', fontWeight: 750 }}>{title}</h1>
          <div style={{ color: C.muted, fontSize: 11, marginTop: 8 }}>{description}</div>
        </div>
        {right}
      </div>
      {children}
    </div>
  );
}

function SectionTitle({ title, description, action }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 13 }}>
      <div>
        <h2 style={{ color: C.ink, fontSize: 14, margin: 0, fontWeight: 720 }}>{title}</h2>
        {description && <div style={{ color: C.muted, fontSize: 10, marginTop: 5 }}>{description}</div>}
      </div>
      {action}
    </div>
  );
}

function Button({ children, tone = 'neutral', small = false }) {
  const colors = tone === 'action'
    ? { color: '#dff1ff', border: '#398dd4', background: 'linear-gradient(180deg, #328cd7, #226da9)' }
    : { color: C.muted, border: C.border, background: '#1a2b3f' };
  return (
    <div style={{
      ...colors,
      borderWidth: 1,
      borderStyle: 'solid',
      borderRadius: 5,
      padding: small ? '5px 9px' : '7px 11px',
      fontSize: small ? 10 : 11,
      fontWeight: 700,
      whiteSpace: 'nowrap',
    }}>{children}</div>
  );
}

function Toggle({ on = true, compact = false }) {
  return (
    <div style={{
      width: compact ? 30 : 34,
      height: compact ? 16 : 18,
      borderRadius: 20,
      padding: 2,
      boxSizing: 'border-box',
      background: on ? C.blueStrong : C.border,
      display: 'flex',
      justifyContent: on ? 'flex-end' : 'flex-start',
      boxShadow: on ? `0 0 12px ${C.blueStrong}55` : 'none',
    }}>
      <span style={{ width: compact ? 12 : 14, height: compact ? 12 : 14, borderRadius: '50%', background: on ? '#e8f5ff' : C.muted }} />
    </div>
  );
}

function FieldRow({ label, value, valueColor = C.ink, first = false }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 0', borderTop: first ? 'none' : `1px solid ${C.border}88` }}>
      <span style={{ color: C.muted, fontSize: 11 }}>{label}</span>
      <span style={{ color: valueColor, fontSize: 11, fontWeight: 650 }}>{value}</span>
    </div>
  );
}

function BasicSettings({ frame }) {
  return (
    <Page
      zoom={0.88}
      kicker="BASIC SETTINGS"
      title="Tomato QoS - Basic Settings"
      description="Traffic classes are shaped on every selected WAN. Save and apply validates the complete configuration before Tomato QoS is restarted."
      right={<div style={{ color: C.faint, fontSize: 10, paddingTop: 25 }}>Configuration / <span style={{ color: C.muted }}>main</span></div>}
    >
      <div style={fadeIn(frame, 1)}>
        <StatusBanner>Tomato QoS is running <span style={{ color: C.faint }}>•</span> 3 WAN interfaces <span style={{ color: C.faint }}>•</span> 10 traffic classes</StatusBanner>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, .92fr) minmax(0, 1.4fr)', gap: 14, marginTop: 14 }}>
        <div style={{ ...panel, padding: 16, ...fadeIn(frame, 4) }}>
          <SectionTitle title="QoS service" description="Global shaping and classification behavior." />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: C.panelRaised, padding: '10px 12px', borderRadius: 5, marginBottom: 9 }}>
            <div>
              <div style={{ color: C.ink, fontSize: 11, fontWeight: 700 }}>Enable QoS</div>
              <div style={{ color: C.faint, fontSize: 9, marginTop: 3 }}>Main QoS is the shaping owner</div>
            </div>
            <Toggle />
          </div>
          <FieldRow first label="Default class" value="Best Effort" />
          <FieldRow label="Reset classified flows after a change" value={<Toggle compact />} />
          <FieldRow label="Classification source" value="DSCP only" valueColor={C.cyan} />
          <div style={{ marginTop: 12, padding: '9px 10px', border: `1px solid ${C.border}`, borderRadius: 5, color: C.muted, fontSize: 9, lineHeight: 1.5 }}>
            <span style={{ color: C.blue, fontWeight: 700 }}>Mark masks</span><br />
            QoS <span style={{ color: C.ink }}>0x000000ff</span> · DPI <span style={{ color: C.ink }}>0x0000c000</span> · Rules <span style={{ color: C.ink }}>0xff000000</span>
          </div>
        </div>
        <div style={{ ...panel, padding: 16, ...fadeIn(frame, 7) }}>
          <SectionTitle title="Selected WANs" description="Capacity values are the usable shaped rates, not line-rate estimates." action={<Button tone="action" small>+ Add WAN</Button>} />
          <div style={{ display: 'grid', gridTemplateColumns: '1.05fr 1.35fr .8fr .8fr', gap: 9, padding: '0 9px 8px', color: C.faint, fontSize: 9, fontWeight: 800, letterSpacing: '.04em', textTransform: 'uppercase' }}>
            <span>Network interface</span><span>Queue profile</span><span style={{ textAlign: 'right' }}>Upload</span><span style={{ textAlign: 'right' }}>Download</span>
          </div>
          {WAN_ROWS.map((row, index) => (
            <div key={row.name} style={{ display: 'grid', gridTemplateColumns: '1.05fr 1.35fr .8fr .8fr', gap: 9, alignItems: 'center', padding: '11px 9px', marginBottom: 5, background: index === 0 ? 'rgba(102, 181, 255, .09)' : C.panelRaised, border: `1px solid ${index === 0 ? C.blue + '44' : C.border}`, borderRadius: 5, ...fadeIn(frame, 10 + index * 3, 6) }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: C.ink, fontSize: 11, fontWeight: 700 }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: row.color }} />{row.name}</div>
              <span style={{ color: C.muted, fontSize: 10 }}>{row.profile}</span>
              <span style={{ color: C.ink, fontSize: 10, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{row.upload}</span>
              <span style={{ color: C.ink, fontSize: 10, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{row.download}</span>
            </div>
          ))}
          <div style={{ color: C.faint, fontSize: 9, marginTop: 10 }}>Select one to four unique OpenWrt WAN interfaces.</div>
        </div>
      </div>
      <div style={{ ...panel, padding: '14px 16px', marginTop: 14, ...fadeIn(frame, 16) }}>
        <SectionTitle title="Ten traffic classes" description="Class names and rates remain visible in the table. Open a class to map it into CAKE priority tins." action={<div style={{ display: 'flex', gap: 7 }}><Button small>Class rates</Button><Button small>CAKE tin mapping</Button></div>} />
        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr repeat(3, 1fr) .9fr', gap: 10, padding: '0 9px 8px', color: C.faint, fontSize: 9, fontWeight: 800, textTransform: 'uppercase' }}>
          <span>Class name</span><span style={{ textAlign: 'right' }}>Upload rate</span><span style={{ textAlign: 'right' }}>Upload ceiling</span><span style={{ textAlign: 'right' }}>Download rate</span><span style={{ textAlign: 'right' }}>Computed</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr repeat(3, 1fr) .9fr', gap: 10, padding: '10px 9px', background: C.panelRaised, borderRadius: 5, alignItems: 'center' }}>
          {CLASS_ROWS.map((row) => <React.Fragment key={row.name}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 7, color: C.ink, fontSize: 10, fontWeight: 650 }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: row.color }} />{row.name}</span>
            <span style={{ textAlign: 'right', color: C.muted, fontSize: 10 }}>{row.up}</span>
            <span style={{ textAlign: 'right', color: C.faint, fontSize: 10 }}>unlimited</span>
            <span style={{ textAlign: 'right', color: C.muted, fontSize: 10 }}>{row.down}</span>
            <span style={{ textAlign: 'right', color: C.cyan, fontSize: 10 }}>24,000 kbit/s</span>
          </React.Fragment>)}
        </div>
      </div>
    </Page>
  );
}

function Donut({ values, colors, frame }) {
  const total = values.reduce((sum, value) => sum + value, 0);
  const circumference = 2 * Math.PI * 35;
  let offset = 0;
  return (
    <svg width="84" height="84" viewBox="0 0 84 84">
      <circle cx="42" cy="42" r="35" fill="none" stroke={C.border} strokeWidth="8" />
      {values.map((value, index) => {
        const length = (value / total) * circumference;
        const dashOffset = -offset + (Math.sin(frame / 18) * (index === 1 ? 1.6 : 0));
        offset += length;
        return <circle key={colors[index]} cx="42" cy="42" r="35" fill="none" stroke={colors[index]} strokeWidth="8" strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={dashOffset} transform="rotate(-90 42 42)" />;
      })}
      <circle cx="42" cy="42" r="26" fill={C.panel} />
      <text x="42" y="40" textAnchor="middle" fill={C.ink} fontSize="11" fontWeight="700">LIVE</text>
      <text x="42" y="52" textAnchor="middle" fill={C.faint} fontSize="7">2 sec poll</text>
    </svg>
  );
}

function MiniChart({ title, value, detail, values, colors, frame }) {
  return (
    <div style={{ ...panel, padding: 13, minHeight: 125 }}>
      <div style={{ color: C.muted, fontSize: 10, marginBottom: 9 }}>{title}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
        <Donut values={values} colors={colors} frame={frame} />
        <div>
          <div style={{ color: C.ink, fontSize: 18, fontWeight: 760, letterSpacing: '-.04em' }}>{value}</div>
          <div style={{ color: C.faint, fontSize: 9, marginTop: 3 }}>{detail}</div>
          <div style={{ display: 'flex', gap: 7, marginTop: 9 }}>
            {colors.slice(0, 3).map((color, index) => <span key={color} style={{ width: 16, height: 3, borderRadius: 3, background: color, opacity: .9 - index * .12 }} />)}
          </div>
        </div>
      </div>
    </div>
  );
}

function QueueStatus({ frame }) {
  const rate = Math.round(428 + Math.sin(frame / 7) * 28);
  const rows = [
    ['wan_vivo', 'Upload', 'Tomato HTB', `${rate} kbit/s`, 'htb', '18.4 MB', '12,804', '0'],
    ['wan_vivo', 'Download', 'Tomato HTB', `${Math.round(rate * 4.3)} kbit/s`, 'cake', '94.1 MB', '48,207', '2'],
    ['wan_tim', 'Download', 'Layered CAKE', `${Math.round(rate * 2.8)} kbit/s`, 'cake', '61.7 MB', '31,996', '0'],
  ];
  return (
    <div style={{ ...panel, padding: 14, ...fadeIn(frame, 8) }}>
      <SectionTitle title="Queue status" description="Live per-WAN queue state shows the active profile and each shaping direction." action={<div style={{ color: C.green, fontSize: 10, fontWeight: 700 }}>● polling</div>} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr .8fr 1.15fr .95fr .6fr .85fr .8fr .55fr', gap: 8, padding: '0 9px 8px', color: C.faint, fontSize: 8, fontWeight: 800, textTransform: 'uppercase' }}>
        <span>WAN</span><span>Direction</span><span>Profile</span><span>Active rate</span><span>Qdisc</span><span style={{ textAlign: 'right' }}>Bytes</span><span style={{ textAlign: 'right' }}>Packets</span><span style={{ textAlign: 'right' }}>Drops</span>
      </div>
      {rows.map((row, index) => <div key={`${row[0]}-${row[1]}`} style={{ display: 'grid', gridTemplateColumns: '1fr .8fr 1.15fr .95fr .6fr .85fr .8fr .55fr', gap: 8, alignItems: 'center', padding: '9px', marginBottom: 4, background: index === 1 ? 'rgba(102, 181, 255, .09)' : C.panelRaised, borderRadius: 5, border: `1px solid ${index === 1 ? C.blue + '3d' : C.border}`, fontSize: 9, ...fadeIn(frame, 12 + index * 3, 5) }}>
        <span style={{ color: C.ink, fontWeight: 700 }}>{row[0]}</span><span style={{ color: row[1] === 'Upload' ? C.cyan : C.violet }}>{row[1]}</span><span style={{ color: C.muted }}>{row[2]}</span><span style={{ color: C.ink, fontVariantNumeric: 'tabular-nums' }}>{row[3]}</span><span style={{ color: C.blue }}>{row[4]}</span><span style={{ color: C.muted, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{row[5]}</span><span style={{ color: C.muted, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{row[6]}</span><span style={{ color: row[7] === '0' ? C.green : C.amber, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{row[7]}</span>
      </div>)}
    </div>
  );
}

function TrafficTable({ frame }) {
  const bars = [
    ['Best Effort', 78, C.blue, '42.8%'],
    ['Streaming', 57, C.violet, '27.4%'],
    ['Interactive', 36, C.amber, '18.3%'],
    ['Realtime', 18, C.coral, '8.9%'],
  ];
  return (
    <div style={{ ...panel, padding: 14, ...fadeIn(frame, 15) }}>
      <SectionTitle title="Traffic by class" description="Capacity shares use the sum of configured active-WAN capacities." />
      {bars.map(([name, width, color, share], index) => {
        const animatedWidth = width + Math.sin((frame + index * 5) / 9) * 3;
        return <div key={name} style={{ display: 'grid', gridTemplateColumns: '84px 1fr 42px', gap: 9, alignItems: 'center', marginTop: index ? 10 : 2 }}>
          <span style={{ color: C.muted, fontSize: 9 }}>{name}</span>
          <div style={{ height: 7, borderRadius: 5, background: C.chrome2, overflow: 'hidden' }}><div style={{ height: '100%', width: `${animatedWidth}%`, borderRadius: 5, background: `linear-gradient(90deg, ${color}, ${color}99)` }} /></div>
          <span style={{ color: C.ink, textAlign: 'right', fontSize: 9, fontVariantNumeric: 'tabular-nums' }}>{share}</span>
        </div>;
      })}
    </div>
  );
}

function Graphs({ frame }) {
  return (
    <Page
      zoom={0.9}
      kicker="LIVE MONITOR"
      title="View Graphs"
      description="Live queue telemetry and traffic distribution across the active WAN interfaces."
      right={<div style={{ color: C.green, fontSize: 10, paddingTop: 25, fontWeight: 700 }}>Last update: just now</div>}
    >
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 7, marginBottom: 13, ...fadeIn(frame, 1) }}>
        <Button tone="action">Refresh now</Button>
        <Button>Stop polling</Button>
        <Button>Show capacity share</Button>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 7, color: C.faint, fontSize: 10 }}>Refresh interval <span style={{ color: C.ink, border: `1px solid ${C.border}`, background: C.panel, borderRadius: 4, padding: '6px 9px' }}>2 seconds⌄</span></div>
      </div>
      <QueueStatus frame={frame} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginTop: 12, ...fadeIn(frame, 13) }}>
        <MiniChart title="Connection distribution" value="1,248" detail="active connections" values={[41, 26, 20, 13]} colors={[C.blue, C.violet, C.amber, C.coral]} frame={frame} />
        <MiniChart title="Upload distribution" value="1.4 MB/s" detail="48,000 kbit/s capacity" values={[48, 25, 17, 10]} colors={[C.cyan, C.blue, C.amber, C.faint]} frame={frame + 4} />
        <MiniChart title="Download distribution" value="8.7 MB/s" detail="300,000 kbit/s capacity" values={[52, 24, 14, 10]} colors={[C.violet, C.blue, C.cyan, C.coral]} frame={frame + 8} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1.18fr .82fr', gap: 12, marginTop: 12 }}>
        <TrafficTable frame={frame} />
        <div style={{ ...panel, padding: 14, ...fadeIn(frame, 18) }}>
          <SectionTitle title="CAKE tins" description="Current priority allocation." />
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 51, padding: '0 3px' }}>
            {[['Bulk', 18, C.faint], ['Best Effort', 34, C.blue], ['Video', 27, C.violet], ['Voice', 43, C.coral]].map(([label, height, color], index) => <div key={label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}><div style={{ height: `${height + Math.sin((frame + index * 8) / 10) * 2}px`, width: '100%', borderRadius: '3px 3px 0 0', background: `linear-gradient(180deg, ${color}, ${color}44)` }} /><span style={{ color: C.faint, fontSize: 8, whiteSpace: 'nowrap' }}>{label}</span></div>)}
          </div>
        </div>
      </div>
    </Page>
  );
}

function Limiter({ frame }) {
  return (
    <Page
      zoom={0.82}
      kicker="EXCLUSIVE SHAPING MODE"
      title="Tomato QoS - Bandwidth Limiter"
      description="The limiter owns a competing HTB root qdisc. It cannot safely share WAN root qdiscs with main QoS."
      right={<Button tone="action">Save & Apply</Button>}
    >
      <div style={fadeIn(frame, 1)}>
        <StatusBanner tone="amber"><strong style={{ color: C.amber }}>Current shaping owner: qos</strong><span style={{ color: C.faint }}>•</span>Changing modes stops the current owner first.</StatusBanner>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '.86fr 1.14fr', gap: 14, marginTop: 14 }}>
        <div style={{ ...panel, padding: 16, ...fadeIn(frame, 5) }}>
          <SectionTitle title="Limiter mode" description="Main QoS and the limiter must never own the same qdisc topology." />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 5, background: C.panelRaised, marginBottom: 9 }}><span style={{ color: C.ink, fontSize: 11, fontWeight: 700 }}>Enable bandwidth limiter</span><Toggle on={false} /></div>
          <FieldRow first label="Shaping mode" value="Exclusive limiter ownership" valueColor={C.cyan} />
          <FieldRow label="Bridge defaults" value="1 configured" />
          <FieldRow label="Ordered host rules" value="3 active" />
          <div style={{ marginTop: 13, padding: 11, border: `1px solid ${C.amber}55`, borderRadius: 5, background: `${C.amber}0b`, color: C.muted, fontSize: 10, lineHeight: 1.45 }}>
            <div style={{ color: C.amber, fontWeight: 750, marginBottom: 4 }}>Explicit mode switch</div>
            Switching stops main Tomato QoS shaping before limiter shaping starts.
          </div>
          <div style={{ marginTop: 12 }}><Button tone="action">Switch to bandwidth limiter</Button></div>
        </div>
        <div style={{ ...panel, padding: 16, ...fadeIn(frame, 8) }}>
          <SectionTitle title="Bridge defaults" description="Default limits apply to hosts not matched by a host rule." action={<Button tone="action" small>+ Add bridge</Button>} />
          <div style={{ display: 'grid', gridTemplateColumns: '1.1fr .8fr .8fr .8fr', gap: 10, padding: '0 9px 8px', color: C.faint, fontSize: 9, fontWeight: 800, textTransform: 'uppercase' }}><span>Bridge device</span><span style={{ textAlign: 'right' }}>Download</span><span style={{ textAlign: 'right' }}>Upload</span><span style={{ textAlign: 'right' }}>Enabled</span></div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.1fr .8fr .8fr .8fr', gap: 10, alignItems: 'center', padding: '13px 9px', background: C.panelRaised, border: `1px solid ${C.border}`, borderRadius: 5, fontSize: 10 }}><span style={{ color: C.ink, fontWeight: 700 }}>br-lan</span><span style={{ color: C.ink, textAlign: 'right' }}>120,000</span><span style={{ color: C.ink, textAlign: 'right' }}>20,000</span><span style={{ display: 'flex', justifyContent: 'flex-end' }}><Toggle compact /></span></div>
          <div style={{ color: C.faint, fontSize: 9, marginTop: 10 }}>Configure up to four LAN bridge devices.</div>
        </div>
      </div>
      <div style={{ ...panel, padding: '14px 16px', marginTop: 14, ...fadeIn(frame, 13) }}>
        <SectionTitle title="Ordered host rules" description="Rules support one host, a range, or a MAC address. UDP rates are enforced with an explicit drop for excess packets." action={<Button tone="action" small>Add host limiter rule</Button>} />
        <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1.2fr .9fr .8fr .8fr .8fr .55fr', gap: 9, padding: '0 9px 8px', color: C.faint, fontSize: 9, fontWeight: 800, textTransform: 'uppercase' }}><span>Address</span><span>Label</span><span style={{ textAlign: 'right' }}>Download</span><span style={{ textAlign: 'right' }}>Upload</span><span style={{ textAlign: 'right' }}>Priority</span><span style={{ textAlign: 'right' }}>TCP limit</span><span style={{ textAlign: 'right' }}>On</span></div>
        {LIMITER_ROWS.map((row, index) => <div key={row.address} style={{ display: 'grid', gridTemplateColumns: '1.25fr 1.2fr .9fr .8fr .8fr .8fr .55fr', gap: 9, alignItems: 'center', padding: '10px 9px', marginBottom: 5, background: index === 0 ? `${row.color}10` : C.panelRaised, border: `1px solid ${index === 0 ? row.color + '55' : C.border}`, borderRadius: 5, fontSize: 10, ...fadeIn(frame, 16 + index * 3, 5) }}><span style={{ color: C.ink, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{row.address}</span><span style={{ color: row.color }}>{row.label}</span><span style={{ color: C.ink, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{row.down}</span><span style={{ color: C.ink, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{row.up}</span><span style={{ color: C.muted, textAlign: 'right' }}>{row.priority}</span><span style={{ color: C.muted, textAlign: 'right' }}>0</span><span style={{ display: 'flex', justifyContent: 'flex-end' }}><Toggle compact /></span></div>)}
      </div>
    </Page>
  );
}

function Screen({ start, end, children }) {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [start, start + 7, end - 7, end], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.ease });
  const x = interpolate(frame, [start, start + 7, end - 7, end], [18, 0, 0, -18], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.ease });
  return <div style={{ position: 'absolute', inset: '66px 0 0 215px', opacity, transform: `translateX(${x}px)`, zIndex: 2 }}>{children}</div>;
}

function TomatoQoSDemo() {
  const frame = useCurrentFrame();
  const active = frame < 48 ? 'Basic Settings' : frame < 96 ? 'View Graphs' : 'Bandwidth Limiter';
  return (
    <AbsoluteFill style={{ background: C.canvas, color: C.ink, fontFamily: FONT, overflow: 'hidden' }}>
      <Header frame={frame} />
      <Sidebar active={active} />
      <Screen start={0} end={48}><BasicSettings frame={frame} /></Screen>
      <Screen start={48} end={96}><Graphs frame={frame - 48} /></Screen>
      <Screen start={96} end={144}><Limiter frame={frame - 96} /></Screen>
      <div style={{ position: 'absolute', left: 238, bottom: 11, color: C.faint, fontSize: 9, letterSpacing: '.04em', zIndex: 6 }}>
        TOMATO QOS <span style={{ color: C.border }}>/</span> OPENWRT NETWORK MANAGEMENT
      </div>
      <div style={{ position: 'absolute', right: 27, bottom: 11, display: 'flex', gap: 5, zIndex: 6 }}>
        {[0, 1, 2].map((index) => <span key={index} style={{ width: index === Math.floor(frame / 48) ? 17 : 5, height: 5, borderRadius: 5, background: index === Math.floor(frame / 48) ? C.blue : C.border }} />)}
      </div>
    </AbsoluteFill>
  );
}

export const RemotionRoot = () => (
  <>
    <Composition
      id="TomatoQoSDemo"
      component={TomatoQoSDemo}
      durationInFrames={144}
      fps={12}
      width={1280}
      height={720}
    />
  </>
);

registerRoot(RemotionRoot);
