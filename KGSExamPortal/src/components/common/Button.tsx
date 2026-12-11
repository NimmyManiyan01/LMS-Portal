import React from 'react';
import {
  TouchableOpacity,
  Text,
  ActivityIndicator,
  ViewStyle,
  TextStyle,
} from 'react-native';
import tw from 'twrnc';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'outline';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
  textStyle,
}) => {
  // Dynamic inline Tailwind CSS utility string resolver
  const getContainerClasses = () => {
    if (disabled) return 'bg-slate-200 border-slate-300';
    switch (variant) {
      case 'secondary':
        return 'bg-slate-600';
      case 'danger':
        return 'bg-red-600';
      case 'outline':
        return 'bg-white border border-slate-300';
      default:
        return 'bg-blue-600';
    }
  };

  const getTextClasses = () => {
    if (disabled) return 'text-slate-500 font-semibold';
    switch (variant) {
      case 'outline':
        return 'text-slate-700';
      default:
        return 'text-white';
    }
  };

  const spinnerColor = disabled
    ? '#475569'
    : variant === 'outline'
    ? '#2563EB'
    : '#FFFFFF';

  return (
    <TouchableOpacity
      style={[
        tw`min-h-12 px-4 py-3 rounded-xl flex-row items-center justify-center ${getContainerClasses()}`,
        disabled && tw`opacity-70`,
        style,
      ]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={1}
    >
      {loading ? (
        <ActivityIndicator color={spinnerColor} size="small" />
      ) : (
        <Text
          style={[
            tw`text-sm font-semibold tracking-wide text-center leading-snug ${getTextClasses()}`,
            textStyle,
          ]}
        >
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
};
