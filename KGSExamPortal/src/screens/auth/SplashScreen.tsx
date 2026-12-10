import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Animated,
  Easing,
  TouchableOpacity,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import tw from 'twrnc';
import { KgsLogo } from '../../components/common/KgsLogo';
import { useAuth } from '../../context/AuthContext';

const { width } = Dimensions.get('window');

export const SplashScreen: React.FC = () => {
  const { checkAuth } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState<boolean>(true);

  // Animated values
  const bgOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.85)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const shimmerTranslateX = useRef(new Animated.Value(-170)).current;

  const titleTranslateY = useRef(new Animated.Value(20)).current;
  const titleOpacity = useRef(new Animated.Value(0)).current;

  const subtitleOpacity = useRef(new Animated.Value(0)).current;
  const statusOpacity = useRef(new Animated.Value(0.5)).current;

  const startCinematicAnimations = () => {
    // 0-200 ms: Background clean light reveal
    Animated.timing(bgOpacity, {
      toValue: 1,
      duration: 200,
      useNativeDriver: true,
    }).start();

    // Kgs logo reveal — 200–800 ms (delay 200ms, duration 600ms, scale 85% to 100%)
    Animated.sequence([
      Animated.delay(200),
      Animated.parallel([
        Animated.timing(logoScale, {
          toValue: 1,
          duration: 600,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    // Brand highlight — 800–1100 ms (delay 800ms, duration 300ms)
    Animated.sequence([
      Animated.delay(800),
      Animated.timing(shimmerTranslateX, {
        toValue: 250,
        duration: 300,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    ]).start();

    // Application title — 1100–1400 ms (delay 1100ms, duration 300ms)
    Animated.sequence([
      Animated.delay(1100),
      Animated.parallel([
        Animated.timing(titleTranslateY, {
          toValue: 0,
          duration: 300,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(titleOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    // Subtitle and loading — 1400–1800 ms (delay 1400ms, duration 400ms)
    Animated.sequence([
      Animated.delay(1400),
      Animated.timing(subtitleOpacity, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }),
    ]).start();

    // Loop 3: Status Text Pulse
    Animated.loop(
      Animated.sequence([
        Animated.timing(statusOpacity, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(statusOpacity, {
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
    <Animated.View style={[tw`flex-1 bg-slate-50 items-center justify-between py-12 px-6`, { opacity: bgOpacity }]}>
      {/* Main Content */}
      <View style={tw`flex-1 items-center justify-center`}>
        {/* Central Logo Badge with Shimmer Light Sweep */}
        <Animated.View
          style={[
            tw`mb-3 overflow-hidden relative rounded-xl`,
            {
              opacity: logoOpacity,
              transform: [{ scale: logoScale }],
            },
          ]}
        >
          <KgsLogo size="lg" />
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
        </Animated.View>

        {/* Animated App Title */}
        <Animated.View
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
        </Animated.View>

        {/* Subtitle */}
        <Animated.View style={[{ opacity: subtitleOpacity }, tw`items-center`]}>
          <Text style={tw`text-xs text-slate-500 tracking-wide text-center font-semibold`}>
            Your digital examination platform
          </Text>
        </Animated.View>
      </View>

      {/* Footer Progress & Status */}
      <View style={tw`w-full items-center`}>
        {checking ? (
          <View style={tw`items-center w-full mb-5`}>
            <ActivityIndicator size="small" color="#1D4ED8" style={tw`mb-3`} />
            <Animated.Text style={[tw`text-blue-600 text-xs font-semibold tracking-wide`, { opacity: statusOpacity }]}>
              Getting things ready…
            </Animated.Text>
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
    </Animated.View>
  );
};
