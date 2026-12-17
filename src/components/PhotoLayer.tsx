import { useEffect, useRef, useState } from 'react';
import { Image as SvgImage } from 'react-native-svg';

type Props = { uri: string; width: number; height: number };

/**
 * A camera picture inside an Svg. A new picture loads in the background while the previous one stays
 * drawn underneath, and only replaces it once it has loaded, so the view never goes blank between frames.
 */
export function PhotoLayer({ uri, width, height }: Props) {
  const [shown, setShown] = useState<string | null>(null);
  const latest = useRef(uri);
  useEffect(() => {
    latest.current = uri;
  }, [uri]);
  return (
    <>
      {shown !== null && shown !== uri && (
        <SvgImage key={shown} href={{ uri: shown }} width={width} height={height} preserveAspectRatio="none" />
      )}
      <SvgImage
        key={uri}
        href={{ uri }}
        width={width}
        height={height}
        preserveAspectRatio="none"
        onLoad={() => {
          if (latest.current === uri) setShown(uri);
        }}
      />
    </>
  );
}
