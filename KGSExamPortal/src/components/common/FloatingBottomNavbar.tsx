import React, { useRef, useEffect } from 'react';
import { View, Text, TouchableOpacity, Animated, Easing } from 'react-native';
import tw from 'twrnc';

export type TabName = 'DASHBOARD' | 'RESULTS' | 'PROFILE';

interface FloatingBottomNavbarProps {
  currentTab: TabName;
  onSelectTab: (tab: TabName) => void;
}

const ExamsIcon = ({ active }: { active: boolean }) => (
  <View style={[tw`w-5 h-5 rounded border-2 items-center justify-center mb-1`, active ? tw`border-white` : tw`border-slate-500`]}>
    <View style={[tw`w-2 h-0.5 rounded-full my-0.2`, active ? tw`bg-white` : tw`bg-slate-500`]} />
    <View style={[tw`w-3 h-0.5 rounded-full my-0.2`, active ? tw`bg-white` : tw`bg-slate-500`]} />
  </View>
);

const MarksIcon = ({ active }: { active: boolean }) => (
  <View style={tw`w-5 h-5 flex-row items-end justify-between px-0.5 mb-1`}>
    <View style={[tw`w-1 h-2 rounded-t`, active ? tw`bg-white` : tw`bg-slate-500`]} />
    <View style={[tw`w-1 h-4 rounded-t`, active ? tw`bg-white` : tw`bg-slate-500`]} />
    <View style={[tw`w-1 h-3 rounded-t`, active ? tw`bg-white` : tw`bg-slate-500`]} />
  </View>
);

const ProfileIcon = ({ active }: { active: boolean }) => (
  <View style={tw`w-5 h-5 items-center justify-center mb-1`}>
    <View style={[tw`w-2 h-2 rounded-full border-2 mb-0.5`, active ? tw`border-white` : tw`border-slate-500`]} />
    <View style={[tw`w-4 h-2 rounded-t-full border-t-2 border-x-2`, active ? tw`border-white` : tw`border-slate-500`]} />
  </View>
);

export const FloatingBottomNavbar: React.FC<FloatingBottomNavbarProps> = ({
  currentTab,
  onSelectTab,
}) => {
  const tabs: { id: TabName; label: string; renderIcon: (active: boolean) => React.ReactNode }[] = [
    { id: 'DASHBOARD', label: 'Exams', renderIcon: (active) => <ExamsIcon active={active} /> },
    { id: 'RESULTS', label: 'Marks', renderIcon: (active) => <MarksIcon active={active} /> },
    { id: 'PROFILE', label: 'Profile', renderIcon: (active) => <ProfileIcon active={active} /> },
  ];

  // Animated floating slide-up effect
  const translateY = useRef(new Animated.Value(40)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 500,
        easing: Easing.out(Easing.back(1.2)),
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  return (
    <Animated.View
      style={[
        tw`absolute bottom-5 left-6 right-6 z-50 bg-white/95 rounded-3xl py-2 px-3 flex-row justify-around items-center border border-slate-200 shadow-xl`,
        {
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      {tabs.map((tab) => {
        const isActive = currentTab === tab.id;

        return (
          <TouchableOpacity
            key={tab.id}
            onPress={() => onSelectTab(tab.id)}
            activeOpacity={0.8}
            style={[
              tw`items-center justify-center px-6 py-2 rounded-2xl`,
              isActive ? tw`bg-blue-600 shadow-sm` : tw`bg-transparent`,
            ]}
          >
            {tab.renderIcon(isActive)}
            <Text
              style={[
                tw`text-xs font-black tracking-wide`,
                isActive ? tw`text-white` : tw`text-slate-500`,
              ]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </Animated.View>
  );
};
