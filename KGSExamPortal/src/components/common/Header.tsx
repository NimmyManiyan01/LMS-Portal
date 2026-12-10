import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import tw from 'twrnc';
import { KgsLogo } from './KgsLogo';

interface HeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightElement?: React.ReactNode;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  subtitle,
  onBack,
  rightElement,
}) => {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        tw`bg-white py-2 px-4 border-b border-slate-200/80 shadow-sm`,
        { paddingTop: Math.max(insets.top, 8) },
      ]}
    >
      <View style={tw`flex-row items-center justify-between min-h-10`}>
        <View style={tw`flex-row items-center flex-1 shrink mr-2 min-w-0`}>
          {onBack && (
            <TouchableOpacity
              onPress={onBack}
              style={tw`mr-2 p-1`}
              activeOpacity={0.8}
            >
              <Text style={tw`text-blue-600 text-xl font-bold`}>←</Text>
            </TouchableOpacity>
          )}
          <View style={tw`flex-1 shrink min-w-0`}>
            <Text style={tw`text-slate-900 text-base font-semibold`} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text style={tw`text-slate-500 text-[11px] font-semibold mt-0.5`} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={tw`shrink-0 flex-row items-center`}>
          {rightElement && <View style={tw`mr-2`}>{rightElement}</View>}
          <KgsLogo size="sm" />
        </View>
      </View>
    </View>
  );
};
