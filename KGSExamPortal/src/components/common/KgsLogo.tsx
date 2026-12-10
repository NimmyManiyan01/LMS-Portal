import React from 'react';
import { View, Image } from 'react-native';
import tw from 'twrnc';

interface KgsLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

export const KgsLogo: React.FC<KgsLogoProps> = ({ size = 'md' }) => {
  const dimension = size === 'lg' ? 84 : size === 'sm' ? 48 : 64;

  return (
    <View
      style={[
        tw`items-center justify-center bg-transparent`,
        { width: dimension, height: dimension },
      ]}
    >
      <Image
        source={require('../../Assests/Logo.png')}
        style={[
          { width: dimension, height: dimension, resizeMode: 'contain' },
        ]}
      />
    </View>
  );
};
