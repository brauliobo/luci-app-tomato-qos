import React from 'react';
import {
  AbsoluteFill,
  Composition,
  Easing,
  Img,
  interpolate,
  registerRoot,
  useCurrentFrame,
} from 'remotion';
import basicCapture from '../../assets/capture-basic.png';
import graphsCapture from '../../assets/capture-graphs.png';
import limiterCapture from '../../assets/capture-limiter.png';

const SCREENS = [
  { source: basicCapture, start: 0, end: 56 },
  { source: graphsCapture, start: 48, end: 104 },
  { source: limiterCapture, start: 96, end: 144 },
];

function Screenshot({ source, start, end }) {
  const frame = useCurrentFrame();
  const initialOpacity = start === 0 ? 1 : 0;
  const opacity = interpolate(
    frame,
    [start, start + 8, end - 8, end],
    [initialOpacity, 1, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.ease },
  );
  const scale = interpolate(
    frame,
    [start, end],
    [1.015, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.ease },
  );

  return (
    <AbsoluteFill style={{ opacity, overflow: 'hidden' }}>
      <Img
        src={source}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: `scale(${scale})`,
        }}
      />
    </AbsoluteFill>
  );
}

function TomatoQoSDemo() {
  return (
    <AbsoluteFill style={{ backgroundColor: '#1d1d1d' }}>
      {SCREENS.map((screen) => <Screenshot key={screen.source} {...screen} />)}
    </AbsoluteFill>
  );
}

export const RemotionRoot = () => (
  <Composition
    id="TomatoQoSDemo"
    component={TomatoQoSDemo}
    durationInFrames={144}
    fps={12}
    width={960}
    height={600}
  />
);

registerRoot(RemotionRoot);
