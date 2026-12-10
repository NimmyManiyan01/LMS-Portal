import React from 'react';
import { View, Image } from 'react-native';
import tw from 'twrnc';

interface KgsLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

export const KgsLogo: React.FC<KgsLogoProps> = ({ size = 'md' }) => {
  const height = size === 'lg' ? 58 : size === 'sm' ? 40 : 52;
  const width = size === 'lg' ? 170 : size === 'sm' ? 120 : 150;

  return (
    <View
      style={[
        tw`items-center justify-center bg-transparent`,
        { height, width },
      ]}
    >
      <Image
        source={require('../../Assests/Logo.png')}
        style={[
          { width, height, resizeMode: 'contain' },
        ]}
      />
    </View>
  );
};
