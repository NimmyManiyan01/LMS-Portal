import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import tw from 'twrnc';
import { KgsLogo } from '../../components/common/KgsLogo';
import { Button } from '../../components/common/Button';
import { useAuth } from '../../context/AuthContext';

interface OtpScreenProps {
  onBack: () => void;
}

const maskEmail = (email: string) => {
  if (!email || !email.includes('@')) return email;
  const [name, domain] = email.split('@');
  if (name.length <= 2) {
    return `${name[0]}*@${domain}`;
  }
  const maskedName = name[0] + '*'.repeat(Math.max(1, name.length - 2)) + name[name.length - 1];
  return `${maskedName}@${domain}`;
};

export const OtpScreen: React.FC<OtpScreenProps> = ({ onBack }) => {
  const { loginEmail, verifyOtp, requestOtp } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(45);
  const [expiryText, setExpiryText] = useState<string>('Code valid for 10 minutes');

  useEffect(() => {
    let totalSeconds = 600;
    const timer = setInterval(() => {
      totalSeconds -= 1;
      if (totalSeconds <= 0) {
        setExpiryText('Verification code expired. Please request a new code.');
        clearInterval(timer);
      } else {
        const mins = Math.floor(totalSeconds / 60);
        const secs = totalSeconds % 60;
        setExpiryText(`Code expires in ${mins}m ${String(secs).padStart(2, '0')}s`);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const inputRef = useRef<TextInput>(null);

  // Cinematic Animated Values
  const iconScale = useRef(new Animated.Value(0)).current;
  const iconOpacity = useRef(new Animated.Value(0)).current;

  const cardOpacity = useRef(new Animated.Value(0)).current;
  const cardTranslateY = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (resendCooldown > 0) {
      timer = setInterval(() => {
        setResendCooldown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    // Sequence Entrance Animation
    Animated.sequence([
      Animated.parallel([
        Animated.timing(iconScale, {
          toValue: 1,
          duration: 700,
          easing: Easing.out(Easing.back(1.5)),
          useNativeDriver: true,
        }),
        Animated.timing(iconOpacity, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(cardOpacity, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(cardTranslateY, {
          toValue: 0,
          duration: 600,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]).start(() => {
      // Auto-focus the input after animation finishes
      setTimeout(() => inputRef.current?.focus(), 100);
    });
  }, []);

  const handleVerify = async (targetCode?: string) => {
    const codeToSubmit = targetCode || code;
    if (!codeToSubmit || codeToSubmit.trim().length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }
    setError(null);
    setLoading(true);

    const res = await verifyOtp(loginEmail, codeToSubmit.trim());
    setLoading(false);

    if (!res.success) {
      setError(res.error || 'Invalid or expired verification code.');
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setError(null);
    const res = await requestOtp(loginEmail);
    if (res.success) {
      setResendCooldown(res.cooldownSeconds || 45);
    } else {
      setError(res.error || 'Failed to resend OTP code.');
    }
  };

  const codeChars = code.split('');

  return (
    <SafeAreaView style={tw`flex-1 bg-slate-50`} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={tw`flex-1 bg-slate-50`}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      <ScrollView
        style={tw`flex-1 bg-slate-50`}
        contentContainerStyle={tw`p-6 pt-4 pb-8`}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Mail Badge */}
        <Animated.View
          style={[
            tw`items-center mb-5`,
            {
              opacity: iconOpacity,
              transform: [{ scale: iconScale }],
            },
          ]}
        >
          <View style={tw`mb-2`}>
            <KgsLogo size="md" />
          </View>
        </Animated.View>

        {/* Light Glass Card */}
        <Animated.View
          style={[
            tw`bg-white rounded-xl py-4 px-6 border border-slate-200/80 shadow-sm`,
            {
              opacity: cardOpacity,
              transform: [{ translateY: cardTranslateY }],
            },
          ]}
        >
          <Text style={tw`text-2xl font-semibold text-slate-900 mb-2 text-center tracking-tight`}>Verify Email</Text>
          <Text style={tw`text-sm text-slate-600 leading-relaxed mb-2 text-center`}>
            Enter the 6-digit verification code sent to{' '}
            <Text style={tw`text-blue-600 font-bold`}>{maskEmail(loginEmail)}</Text>.
          </Text>
          <Text style={tw`text-xs text-slate-500 font-medium text-center mb-6`}>
            {expiryText}
          </Text>

          {error ? (
            <View style={tw`bg-red-50 border border-red-200 rounded-lg p-2.5 mb-4`}>
              <Text style={tw`text-red-600 text-xs text-center font-semibold`}>{error}</Text>
            </View>
          ) : null}

          {/* Interactive 6-Digit OTP Box Grid */}
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => inputRef.current?.focus()}
            style={tw`relative mb-4`}
          >
            <View style={tw`flex-row justify-center gap-2`}>
              {[0, 1, 2, 3, 4, 5].map((idx) => {
                const char = codeChars[idx] || '';
                const isFilled = char !== '';
                const isCurrent = code.length === idx || (idx === 5 && code.length === 6);

                return (
                  <View
                    key={idx}
                    style={[
                      tw`w-11 h-13 rounded-xl bg-slate-50 border-2 border-slate-200 items-center justify-center`,
                      isFilled ? tw`border-blue-600 bg-blue-50` : null,
                      isCurrent && !isFilled ? tw`border-blue-500 bg-blue-50/40` : null,
                    ]}
                  >
                    <Text
                      style={[
                        tw`text-2xl font-black text-slate-400`,
                        isFilled ? tw`text-blue-700` : null,
                      ]}
                    >
                      {char || ''}
                    </Text>
                  </View>
                );
              })}
            </View>

            {/* Hidden Input overlaid on top of the 6 digit boxes */}
            <TextInput
              ref={inputRef}
              value={code}
              onChangeText={(val) => {
                const cleaned = val.replace(/[^0-9]/g, '').slice(0, 6);
                setCode(cleaned);
                setError(null);
                if (cleaned.length === 6 && !loading) {
                  handleVerify(cleaned);
                }
              }}
              keyboardType="number-pad"
              maxLength={6}
              autoFocus={true}
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              style={tw`absolute inset-0 opacity-0`}
            />
          </TouchableOpacity>

          <Button
            title="Verify OTP"
            onPress={() => handleVerify(code)}
            loading={loading}
            disabled={code.length !== 6 || loading}
            style={tw`mt-4`}
          />
          <Text style={tw`text-[11px] text-slate-400 text-center mt-2`}>
            Code verifies automatically once 6 digits are entered
          </Text>

          {/* Automatic Submit Loading Indicator */}
          {loading ? (
            <View style={tw`my-2 items-center flex-row justify-center gap-2`}>
              <ActivityIndicator size="small" color="#057A55" />
              <Text style={tw`text-xs font-bold text-[#057A55]`}>Verifying code...</Text>
            </View>
          ) : null}

          {/* Resend Cooldown Section */}
          <View style={tw`items-center mt-5`}>
            {resendCooldown > 0 ? (
              <Text style={tw`text-xs text-slate-500 font-medium py-2 text-center`}>
                Resend code in {String(Math.floor(resendCooldown / 60)).padStart(2, '0')}:
                {String(resendCooldown % 60).padStart(2, '0')}
              </Text>
            ) : (
              <TouchableOpacity onPress={handleResend} style={tw`py-3 px-4`} activeOpacity={0.8}>
                <Text style={tw`text-sm text-blue-600 font-extrabold`}>Resend OTP Code</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity style={tw`py-3 px-4 mt-2`} onPress={onBack} activeOpacity={0.8}>
              <Text style={tw`text-xs text-blue-600 font-bold`}>← Change Email Address</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>
  );
};
