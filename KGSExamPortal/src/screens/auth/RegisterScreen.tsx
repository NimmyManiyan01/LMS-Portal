import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import tw from 'twrnc';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { KgsLogo } from '../../components/common/KgsLogo';
import { useAuth } from '../../context/AuthContext';

interface RegisterScreenProps {
  onNavigateLogin: () => void;
  onNavigateOtp: () => void;
}

export const RegisterScreen: React.FC<RegisterScreenProps> = ({
  onNavigateLogin,
  onNavigateOtp,
}) => {
  const { register } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [college, setCollege] = useState('');
  const [branch, setBranch] = useState('');
  const [passOutYear, setPassOutYear] = useState('');
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [monitoringAccepted, setMonitoringAccepted] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Cinematic Animated Values
  const headerOpacity = useRef(new Animated.Value(0)).current;
  const headerTranslateY = useRef(new Animated.Value(-24)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const cardTranslateY = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(headerOpacity, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(headerTranslateY, {
          toValue: 0,
          duration: 600,
          easing: Easing.out(Easing.back(1.2)),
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
    ]).start();
  }, []);

  const emailPattern = /^[\w.!#$%&'*+/=?^`{|}~-]+@[\w-]+(?:\.[\w-]+)+$/;
  const isFormValid =
    fullName.trim().length >= 2 &&
    emailPattern.test(email.trim()) &&
    college.trim().length >= 2 &&
    privacyAccepted &&
    monitoringAccepted;

  const handleRegister = async () => {
    if (!fullName.trim() || !email.trim() || !college.trim()) {
      setError('Please fill in all mandatory fields (Name, Email, College)');
      return;
    }
    if (!/^[\w.!#$%&'*+/=?^`{|}~-]+@[\w-]+(?:\.[\w-]+)+$/.test(email.trim())) {
      setError('Please enter a valid email address');
      return;
    }
    if (!privacyAccepted || !monitoringAccepted) {
      setError('You must accept the Privacy Policy and Integrity Rules to register');
      return;
    }

    setError(null);
    setLoading(true);

    const res = await register({
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      college: college.trim(),
      branch: branch.trim(),
      passOutYear: passOutYear.trim() ? Number(passOutYear.trim()) : undefined,
      privacyAccepted,
      monitoringAccepted,
    });

    setLoading(false);

    if (res.success) {
      onNavigateOtp();
    } else {
      setError(res.error || 'Failed to register student profile.');
    }
  };

  return (
    <SafeAreaView style={tw`flex-1 bg-slate-50`} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={tw`flex-1 bg-slate-50`}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      <ScrollView
        style={tw`flex-1 bg-slate-50`}
        contentContainerStyle={tw`p-6 pt-3 pb-8`}
        keyboardShouldPersistTaps="handled"
      >
        {/* Back Button */}
        <TouchableOpacity
          onPress={onNavigateLogin}
          activeOpacity={0.8}
          style={tw`flex-row items-center mb-2 py-1.5 px-1`}
        >
          <Text style={tw`text-sm font-bold text-blue-600 mr-1.5`}>←</Text>
          <Text style={tw`text-sm font-semibold text-blue-600`}>Back to login</Text>
        </TouchableOpacity>

        {/* Header Section */}
        <Animated.View
          style={[
            tw`items-center mb-2`,
            {
              opacity: headerOpacity,
              transform: [{ translateY: headerTranslateY }],
            },
          ]}
        >
          <View style={tw`mb-1`}>
            <KgsLogo size="sm" />
          </View>
          <Text style={tw`text-lg font-semibold text-slate-900 tracking-tight`}>Candidate Registration</Text>
          <Text style={tw`text-xs text-slate-500 font-medium tracking-wide mt-0.5`}>Set up your account to start taking exams</Text>
        </Animated.View>

        {/* Form Card */}
        <Animated.View
          style={[
            tw`bg-white rounded-xl py-4 px-6 border border-slate-200/80 shadow-sm`,
            {
              opacity: cardOpacity,
              transform: [{ translateY: cardTranslateY }],
            },
          ]}
        >
          <Text style={tw`text-lg font-semibold text-slate-900 mb-4`}>Student Details</Text>

          {error ? (
            <View style={tw`bg-red-50 border border-red-200 rounded-xl p-3 mb-3.5`}>
              <Text style={tw`text-red-600 text-xs text-center font-bold`}>{error}</Text>
            </View>
          ) : null}

          <Input
            label="Full Name"
            placeholder="e.g. Rahul Sharma"
            value={fullName}
            onChangeText={(val) => {
              setFullName(val);
              setError(null);
            }}
            required
          />

          <Input
            label="Email Address"
            placeholder="e.g. rahul@college.edu"
            value={email}
            onChangeText={(val) => {
              setEmail(val);
              setError(null);
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            required
          />

          <Input
            label="Phone Number (Optional)"
            placeholder="e.g. 9876543210"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />

          <Input
            label="College / Institution Name"
            placeholder="Enter college name"
            value={college}
            onChangeText={(val) => {
              setCollege(val);
              setError(null);
            }}
            required
          />

          <Input
            label="Branch / Department (Optional)"
            placeholder="Enter department"
            value={branch}
            onChangeText={setBranch}
          />

          <Input
            label="Graduation year (Optional)"
            placeholder="e.g. 2025"
            value={passOutYear}
            onChangeText={(val) => {
              const cleaned = val.replace(/[^0-9]/g, '').slice(0, 4);
              setPassOutYear(cleaned);
              setError(null);
            }}
            keyboardType="number-pad"
            maxLength={4}
          />

          {/* Policy Checkboxes */}
          <TouchableOpacity
            style={tw`flex-row items-center my-2`}
            onPress={() => setPrivacyAccepted(!privacyAccepted)}
            activeOpacity={1}
          >
            <View style={[tw`w-5 h-5 rounded border-2 border-slate-400 items-center justify-center mr-2.5 bg-white`, privacyAccepted ? tw`bg-blue-600 border-blue-600` : null]}>
              {privacyAccepted ? <Text style={tw`text-white text-xs font-bold`}>✓</Text> : null}
            </View>
            <Text style={tw`text-xs text-slate-700 flex-1`}>
              I agree to the <Text style={tw`text-blue-600 font-bold`}>Privacy Policy</Text>{' '}
              <Text style={tw`text-red-500`}>*</Text>
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={tw`flex-row items-center my-2`}
            onPress={() => setMonitoringAccepted(!monitoringAccepted)}
            activeOpacity={1}
          >
            <View style={[tw`w-5 h-5 rounded border-2 border-slate-400 items-center justify-center mr-2.5 bg-white`, monitoringAccepted ? tw`bg-blue-600 border-blue-600` : null]}>
              {monitoringAccepted ? <Text style={tw`text-white text-xs font-bold`}>✓</Text> : null}
            </View>
            <Text style={tw`text-xs text-slate-700 flex-1`}>
              I accept <Text style={tw`text-blue-600 font-bold`}>Examination Integrity Rules</Text>{' '}
              <Text style={tw`text-red-500`}>*</Text>
            </Text>
          </TouchableOpacity>

          <Button
            title="Send OTP"
            onPress={handleRegister}
            loading={loading}
            disabled={!isFormValid || loading}
            style={tw`mt-3`}
          />
        </Animated.View>

        <View style={tw`flex-row justify-center items-center mt-2`}>
          <Text style={tw`text-sm text-slate-500 mr-1.5`}>Already registered?</Text>
          <TouchableOpacity onPress={onNavigateLogin} activeOpacity={1} style={tw`py-3 px-2`}>
            <Text style={tw`text-sm font-extrabold text-blue-600`}>Sign In Here</Text>
          </TouchableOpacity>
        </View>

        <View style={tw`items-center mt-1`}>
          <TouchableOpacity
            onPress={() => Linking.openURL('https://white-island-06c11b900.5.azurestaticapps.net/privacy-policy')}
            activeOpacity={0.8}
            style={tw`py-3 px-3 items-center`}
            accessibilityRole="link"
            accessibilityLabel="Privacy Policy and Data Security"
          >
            <Text style={tw`text-xs font-semibold text-blue-600`}>Privacy Policy & Data Security</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>
  );
};
