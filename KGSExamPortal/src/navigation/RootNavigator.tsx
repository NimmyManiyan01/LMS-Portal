import React, { useState, useEffect, useRef } from 'react';
import { View, Animated } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import tw from 'twrnc';
import { useAuth } from '../context/AuthContext';
import { SplashScreen } from '../screens/auth/SplashScreen';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { OtpScreen } from '../screens/auth/OtpScreen';
import { DashboardScreen } from '../screens/dashboard/DashboardScreen';
import { ProfileScreen } from '../screens/dashboard/ProfileScreen';
import { ExamDetailsScreen } from '../screens/exam/ExamDetailsScreen';
import { ReadinessScreen } from '../screens/exam/ReadinessScreen';
import { ExamPlayerScreen } from '../screens/exam/ExamPlayerScreen';
import { SubmissionConfirmationScreen } from '../screens/exam/SubmissionConfirmationScreen';
import { ResultsScreen } from '../screens/results/ResultsScreen';
import { UpdateModal } from '../components/modals/UpdateModal';
import { apiRequest } from '../api/client';
import { Exam } from '../types';

const Stack = createNativeStackNavigator();

export const RootNavigator: React.FC = () => {
  const { isLoading, isAuthenticated } = useAuth();
  const [currentScreen, setCurrentScreen] = useState<string>('LOGIN');
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [updateInfo, setUpdateInfo] = useState<{
    visible: boolean;
    latestVersionName: string;
    updateUrl?: string;
    releaseNotes?: string;
  }>({ visible: false, latestVersionName: '2.0' });

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const currentVersionCode = 1; // Installed build version (v1.0)

  useEffect(() => {
    const checkAppVersion = async () => {
      try {
        const res = await apiRequest<any>('/health');
        if (res.data?.latestVersionCode && res.data.latestVersionCode > currentVersionCode) {
          setUpdateInfo({
            visible: true,
            latestVersionName: res.data.latestVersionName || '2.0',
            updateUrl: res.data.updateUrl,
            releaseNotes: res.data.releaseNotes,
          });
        }
      } catch {
        // Fallback
      }
    };
    checkAppVersion();
  }, []);

  useEffect(() => {
    if (!isLoading) {
      fadeAnim.setValue(0);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 350,
        useNativeDriver: true,
      }).start();
    }
  }, [isLoading]);

  if (isLoading) {
    return <SplashScreen />;
  }

  return (
    <NavigationContainer>
      <SafeAreaView style={tw`flex-1 bg-slate-50`} edges={['top', 'bottom']}>
        <Animated.View style={[tw`flex-1 bg-slate-50`, { opacity: fadeAnim }]}>
          {!isAuthenticated ? (
            // Unauthenticated Flow
            currentScreen === 'REGISTER' ? (
              <RegisterScreen
                onNavigateLogin={() => setCurrentScreen('LOGIN')}
                onNavigateOtp={() => setCurrentScreen('OTP')}
              />
            ) : currentScreen === 'OTP' ? (
              <OtpScreen onBack={() => setCurrentScreen('LOGIN')} />
            ) : (
              <LoginScreen
                onNavigateRegister={() => setCurrentScreen('REGISTER')}
                onNavigateOtp={() => setCurrentScreen('OTP')}
              />
            )
          ) : (
            // Authenticated Flow
            (() => {
              switch (currentScreen) {
                case 'PROFILE':
                  return <ProfileScreen onBack={() => setCurrentScreen('DASHBOARD')} />;
                case 'RESULTS':
                  return <ResultsScreen onBack={() => setCurrentScreen('DASHBOARD')} />;
                case 'EXAM_DETAILS':
                  if (!selectedExam) {
                    return (
                      <DashboardScreen
                        onSelectExam={setSelectedExam}
                        onNavigateProfile={() => setCurrentScreen('PROFILE')}
                        onNavigateResults={() => setCurrentScreen('RESULTS')}
                      />
                    );
                  }
                  return (
                    <ExamDetailsScreen
                      exam={selectedExam}
                      onBack={() => {
                        setSelectedExam(null);
                        setCurrentScreen('DASHBOARD');
                      }}
                      onProceedReadiness={() => setCurrentScreen('READINESS')}
                    />
                  );
                case 'READINESS':
                  if (!selectedExam) {
                    return (
                      <DashboardScreen
                        onSelectExam={setSelectedExam}
                        onNavigateProfile={() => setCurrentScreen('PROFILE')}
                        onNavigateResults={() => setCurrentScreen('RESULTS')}
                      />
                    );
                  }
                  return (
                    <ReadinessScreen
                      exam={selectedExam}
                      onBack={() => setCurrentScreen('EXAM_DETAILS')}
                      onExamStarted={() => setCurrentScreen('EXAM_PLAYER')}
                    />
                  );
                case 'EXAM_PLAYER':
                  return (
                    <ExamPlayerScreen
                      onExamSubmitted={() => setCurrentScreen('SUBMITTED')}
                    />
                  );
                case 'SUBMITTED':
                  return (
                    <SubmissionConfirmationScreen
                      onReturnDashboard={() => {
                        setSelectedExam(null);
                        setCurrentScreen('DASHBOARD');
                      }}
                    />
                  );
                case 'DASHBOARD':
                default:
                  return (
                    <DashboardScreen
                      onSelectExam={(exam) => {
                        setSelectedExam(exam);
                        setCurrentScreen((exam as any).status === 'IN_PROGRESS' ? 'READINESS' : 'EXAM_DETAILS');
                      }}
                      onNavigateProfile={() => setCurrentScreen('PROFILE')}
                      onNavigateResults={() => setCurrentScreen('RESULTS')}
                    />
                  );
              }
            })()
          )}
        </Animated.View>

        {/* Update Available Modal */}
        <UpdateModal
          visible={updateInfo.visible}
          latestVersionName={updateInfo.latestVersionName}
          updateUrl={updateInfo.updateUrl}
          releaseNotes={updateInfo.releaseNotes}
          onDismiss={() => setUpdateInfo((prev) => ({ ...prev, visible: false }))}
        />
      </SafeAreaView>
    </NavigationContainer>
  );
};
