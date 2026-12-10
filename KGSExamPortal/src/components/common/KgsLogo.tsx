import React, { useEffect, useRef } from 'react';
import { View, Image, Animated } from 'react-native';
import tw from 'twrnc';

interface KgsLogoProps {
  size?: 'sm' | 'md' | 'lg';
  highlight?: boolean;
}

export const KgsLogo: React.FC<KgsLogoProps> = ({ size = 'md', highlight = false }) => {
  const height = size === 'lg' ? 58 : size === 'sm' ? 40 : 52;
  const width = size === 'lg' ? 170 : size === 'sm' ? 120 : 150;

  const shimmerTranslateX = useRef(new Animated.Value(-width)).current;

  useEffect(() => {
    if (highlight) {
      // Brand highlight — 800–1100 ms (delay 800ms, duration 300ms)
      const timer = setTimeout(() => {
        Animated.timing(shimmerTranslateX, {
          toValue: width * 1.5,
          duration: 300,
          useNativeDriver: true,
        }).start();
      }, 800);
      return () => clearTimeout(timer);
    }
  }, [highlight, width]);

  return (
    <View
      style={[
        tw`items-center justify-center bg-transparent overflow-hidden relative`,
        { height, width },
      ]}
    >
      <Image
        source={require('../../Assests/Logo.png')}
        style={[
          { width, height, resizeMode: 'contain' },
        ]}
      />
      {highlight && (
        <Animated.View
          style={[
            tw`absolute inset-y-0 w-10 bg-white opacity-40`,
            {
              transform: [
                { translateX: shimmerTranslateX },
                { skewX: '-20deg' },
              ],
            },
          ]}
        />
      )}
    </View>
  );
};
