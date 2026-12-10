import React from 'react';
import { View, Text } from 'react-native';
import tw from 'twrnc';

interface KgsLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

export const KgsLogo: React.FC<KgsLogoProps> = ({ size = 'md' }) => {
  const dimension = size === 'lg' ? 80 : size === 'sm' ? 48 : 64;
  const textSize = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-sm' : 'text-xl';

  return (
    <View
      style={[
        tw`rounded-2xl bg-white items-center justify-center border-2 border-blue-600 shadow-sm relative overflow-hidden`,
        { width: dimension, height: dimension },
      ]}
    >
      {/* Outer accent ring effect */}
      <View style={tw`absolute inset-1 rounded-xl border border-blue-200 opacity-60`} />

      <View style={tw`flex-row items-center`}>
        <Text style={tw`${textSize} font-black text-blue-700 tracking-tighter`}>KGS</Text>
      </View>
      {/* Green brand leaf accent dot */}
      <View style={tw`absolute bottom-2 right-2 w-2.5 h-2.5 rounded-full bg-emerald-600`} />
    </View>
  );
};
