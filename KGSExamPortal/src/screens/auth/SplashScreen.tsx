import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Animated as RNAnimated,
  Easing,
  TouchableOpacity,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withRepeat,
  Easing as ReanimatedEasing,
} from 'react-native-reanimated';
import tw from 'twrnc';
import { KgsLogo } from '../../components/common/KgsLogo';
import { useAuth } from '../../context/AuthContext';

const { width } = Dimensions.get('window');

const ReanimatedSpinner = () => {
  const rotation = useSharedValue(0);

  useEffect(() => {
    rotation.value = withRepeat(
      withTiming(360, { duration: 1000, easing: ReanimatedEasing.linear }),
      -1,
      false
    );
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  return (
    <Animated.View style={[tw`w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full mb-3`, animatedStyle]} />
  );
};

export const SplashScreen: React.FC = () => {
  const { checkAuth } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState<boolean>(true);

  // Reanimated values for logo reveal (200-800ms, scale 85% to 100%, fade-in)
  const logoScale = useSharedValue(0.85);
  const logoOpacity = useSharedValue(0);

  // Animated values for other elements
  const bgOpacity = useRef(new RNAnimated.Value(0)).current;
  const titleTranslateY = useRef(new RNAnimated.Value(20)).current;
  const titleOpacity = useRef(new RNAnimated.Value(0)).current;
  const subtitleOpacity = useRef(new RNAnimated.Value(0)).current;
  const statusOpacity = useRef(new RNAnimated.Value(0.5)).current;

  const animatedLogoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoScale.value }],
    opacity: logoOpacity.value,
  }));

  const startCinematicAnimations = () => {
    // 0-200 ms: Background clean light reveal
    RNAnimated.timing(bgOpacity, {
      toValue: 1,
      duration: 200,
      useNativeDriver: true,
    }).start();

    // Kgs logo reveal — 200–800 ms (delay 200ms, duration 600ms, scale 85% to 100%)
    logoScale.value = withDelay(
      200,
      withTiming(1, {
        duration: 600,
        easing: ReanimatedEasing.out(ReanimatedEasing.cubic),
      })
    );
    logoOpacity.value = withDelay(200, withTiming(1, { duration: 600 }));

    // Application title — 1100–1400 ms (delay 1100ms, duration 300ms)
    RNAnimated.sequence([
      RNAnimated.delay(1100),
      RNAnimated.parallel([
        RNAnimated.timing(titleTranslateY, {
          toValue: 0,
          duration: 300,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        RNAnimated.timing(titleOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    // Subtitle and loading — 1400–1800 ms (delay 1400ms, duration 400ms)
    RNAnimated.sequence([
      RNAnimated.delay(1400),
      RNAnimated.timing(subtitleOpacity, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }),
    ]).start();

    // Loop 3: Status Text Pulse
    RNAnimated.loop(
      RNAnimated.sequence([
        RNAnimated.timing(statusOpacity, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        RNAnimated.timing(statusOpacity, {
          toValue: 0.4,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    ).start();
  };

  const initSessionCheck = async () => {
    setChecking(true);
    setError(null);

    // Optimal 2.0s splash screen display duration
    const minDisplayTimer = new Promise((resolve) => setTimeout(resolve, 2000));

    try {
      await Promise.all([checkAuth(), minDisplayTimer]);
    } catch (err: any) {
      await minDisplayTimer;
      setError(
        err.message || 'Unable to connect to examination server. Please verify connection.'
      );
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    startCinematicAnimations();
    initSessionCheck();
  }, []);

  return (
    <RNAnimated.View style={[tw`flex-1 bg-slate-50 items-center justify-between py-12 px-6`, { opacity: bgOpacity }]}>
      {/* Main Content */}
      <View style={tw`flex-1 items-center justify-center`}>
        {/* Central Logo Badge using React Native Reanimated */}
        <Animated.View style={[tw`mb-3`, animatedLogoStyle]}>
          <KgsLogo size="lg" highlight={true} />
        </Animated.View>

        {/* Animated App Title */}
        <RNAnimated.View
          style={[
            tw`items-center`,
            {
              opacity: titleOpacity,
              transform: [{ translateY: titleTranslateY }],
            },
          ]}
        >
          <Text style={tw`text-2xl font-semibold text-slate-900 text-center tracking-tight`}>
            KGS Exam Portal
          </Text>
        </RNAnimated.View>

        {/* Subtitle */}
        <RNAnimated.View style={[{ opacity: subtitleOpacity }, tw`items-center`]}>
          <Text style={tw`text-xs text-slate-500 tracking-wide text-center font-semibold`}>
            Your digital examination platform
          </Text>
        </RNAnimated.View>
      </View>

      {/* Footer Progress & Status */}
      <View style={tw`w-full items-center`}>
        {checking ? (
          <View style={tw`items-center w-full mb-5`}>
            <ReanimatedSpinner />
            <RNAnimated.Text style={[tw`text-blue-600 text-xs font-semibold tracking-wide`, { opacity: statusOpacity }]}>
              Getting things ready…
            </RNAnimated.Text>
          </View>
        ) : error ? (
          <View style={tw`items-center mb-5 px-4`}>
            <Text style={tw`text-red-600 text-xs text-center mb-3 leading-4`}>{error}</Text>
            <TouchableOpacity style={tw`bg-blue-600 px-5 py-2.5 rounded-lg`} onPress={initSessionCheck} activeOpacity={0.8}>
              <Text style={tw`text-white font-bold text-xs`}>Retry Connection</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    </RNAnimated.View>
  );
};
