import { createContext, use, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg from 'react-native-svg';

/** How many times larger than its layout size an Svg is drawn, so that scaling it up stays sharp. */
export const Detail = createContext(1);

type Props = {
  width: number;
  height: number;
  /** The units drawn in, when they are not `width` by `height`. */
  viewBox?: string;
  children: ReactNode;
};

/**
 * An Svg that takes up `width` by `height`. Android draws an Svg to a
 * bitmap of its layout size, so inside a Zoomable it is laid out larger and scaled back down.
 */
export function DetailSvg({ width, height, viewBox, children }: Props) {
  const detail = use(Detail);
  if (detail === 1) return <Svg width={width} height={height} viewBox={viewBox}>{children}</Svg>;
  const large = { width: width * detail, height: height * detail };
  return (
    <View style={{ width, height }}>
      <View style={[styles.large, large, { transform: [{ scale: 1 / detail }] }]}>
        <Svg {...large} viewBox={viewBox ?? `0 0 ${width} ${height}`}>{children}</Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  large: { position: 'absolute', left: 0, top: 0, transformOrigin: 'top left' },
});
