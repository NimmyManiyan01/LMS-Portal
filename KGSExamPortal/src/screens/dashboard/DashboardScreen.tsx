import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  AppState,
  Animated,
  Easing,
} from 'react-native';
import tw from 'twrnc';
import { Exam } from '../../types';
import * as examApi from '../../api/examApi';
import { useAuth } from '../../context/AuthContext';
import { KgsLogo } from '../../components/common/KgsLogo';
import { formatLocalDateTime } from '../../components/exam/ReadinessChecklist';

const MarksIcon = () => (
  <View style={tw`w-4 h-4 flex-row items-end justify-between px-0.5`}>
    <View style={tw`w-0.5 h-2 bg-slate-700 rounded-t`} />
    <View style={tw`w-0.5 h-3.5 bg-slate-700 rounded-t`} />
    <View style={tw`w-0.5 h-3 bg-slate-700 rounded-t`} />
  </View>
);

const ProfileIcon = () => (
  <View style={tw`w-4 h-4 items-center justify-center`}>
    <View style={tw`w-1.5 h-1.5 rounded-full border border-slate-700 mb-0.5`} />
    <View style={tw`w-3 h-1.5 rounded-t-full border-t border-x border-slate-700`} />
  </View>
);

interface DashboardScreenProps {
  onSelectExam: (exam: Exam) => void;
  onNavigateProfile?: () => void;
  onNavigateResults?: () => void;
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  onSelectExam,
  onNavigateProfile,
  onNavigateResults,
}) => {
  const { student } = useAuth();
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Animated Values
  const headerOpacity = useRef(new Animated.Value(0)).current;
  const headerTranslateY = useRef(new Animated.Value(-20)).current;
  const listOpacity = useRef(new Animated.Value(0)).current;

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
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(listOpacity, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const fetchExams = async () => {
    setError(null);
    const res = await examApi.getExams();
    setLoading(false);
    setRefreshing(false);

    if (res.data) {
      setExams(res.data);
    } else {
      setError(res.error || 'Failed to load assigned examinations');
    }
  };

  useEffect(() => {
    fetchExams();

    // FR-EXAM-07: Refresh examination statuses when application becomes active
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        fetchExams();
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchExams();
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'IN_PROGRESS':
        return { label: 'In progress', style: tw`bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200/80`, textStyle: tw`text-blue-700 text-[11px] font-semibold tracking-wide` };
      case 'AVAILABLE':
        return { label: 'Available', style: tw`bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200/80`, textStyle: tw`text-emerald-700 text-[11px] font-semibold tracking-wide` };
      case 'UPCOMING':
        return { label: 'Upcoming', style: tw`bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200/80`, textStyle: tw`text-amber-700 text-[11px] font-semibold tracking-wide` };
      default:
        return { label: 'Available', style: tw`bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200/80`, textStyle: tw`text-emerald-700 text-[11px] font-semibold tracking-wide` };
    }
  };

  return (
    <View style={tw`flex-1 bg-slate-50`}>
      {/* Top Welcome Bar */}
      <Animated.View
        style={[
          tw`bg-white py-2.5 px-4 border-b border-slate-200/80 shadow-sm`,
          {
            opacity: headerOpacity,
            transform: [{ translateY: headerTranslateY }],
          },
        ]}
      >
        {/* Row 1: Logo and Quick Navigation Action Buttons */}
        <View style={tw`flex-row justify-between items-center mb-1.5`}>
          <KgsLogo size="sm" />

          <View style={tw`flex-row items-center gap-2`}>
            {onNavigateResults && (
              <TouchableOpacity
                style={tw`flex-row items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200/80`}
                onPress={onNavigateResults}
                activeOpacity={0.7}
              >
                <MarksIcon />
                <Text style={tw`text-[11px] font-semibold text-slate-700`}>Marks</Text>
              </TouchableOpacity>
            )}
            {onNavigateProfile && (
              <TouchableOpacity
                style={tw`flex-row items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200/80`}
                onPress={onNavigateProfile}
                activeOpacity={0.7}
              >
                <ProfileIcon />
                <Text style={tw`text-[11px] font-semibold text-slate-700`}>Profile</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Row 2: Welcome Back & Student ID */}
        <View style={tw`flex-row justify-between items-center`}>
          <Text style={tw`text-xs font-semibold text-slate-800 tracking-tight`} numberOfLines={1}>
            Welcome, {student?.fullName || 'Candidate'}
          </Text>
          <Text style={tw`text-[10px] text-slate-500 font-medium`} numberOfLines={1}>
            ID: <Text style={tw`text-slate-700 font-semibold`}>{student?.studentId || 'KGS-STUDENT'}</Text>
          </Text>
        </View>
      </Animated.View>

      <Text style={tw`text-lg font-semibold text-slate-900 mx-4.5 mt-5 mb-2.5 tracking-wide`}>My Examinations</Text>

      {loading ? (
        <Animated.View style={[tw`flex-1 justify-center items-center p-6`, { opacity: listOpacity }]}>
          <ActivityIndicator size="small" color="#1D4ED8" />
          <Text style={tw`text-xs text-slate-500 font-medium mt-3`}>Getting your examinations ready…</Text>
        </Animated.View>
      ) : error ? (
        <View style={tw`flex-1 justify-center items-center p-6`}>
          <Text style={tw`text-red-600 text-sm text-center mb-3.5`}>{error}</Text>
          <TouchableOpacity style={tw`bg-blue-600 px-4.5 py-2.5 rounded-lg`} onPress={fetchExams} activeOpacity={0.8}>
            <Text style={tw`text-white font-bold text-xs`}>Retry Connection</Text>
          </TouchableOpacity>
        </View>
      ) : exams.length === 0 ? (
        <View style={tw`flex-1 justify-center items-center p-6`}>
          <Text style={tw`text-slate-500 text-sm text-center leading-5`}>
            No active or assigned examinations found for your account.
          </Text>
        </View>
      ) : (
        <Animated.View style={[tw`flex-1`, { opacity: listOpacity }]}>
          <FlatList
            data={exams}
            keyExtractor={(item) => item._id || item.code}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor="#2563EB"
              />
            }
            contentContainerStyle={tw`px-4 pb-28`}
            renderItem={({ item }) => {
              const badge = getStatusBadge((item as any).status);
              const isResume = (item as any).status === 'IN_PROGRESS';

              return (
                <View style={tw`bg-white rounded-xl p-4 mb-2.5 border border-slate-200/80 shadow-sm`}>
                  {/* Card Header */}
                  <View style={tw`flex-row justify-between items-start mb-2.5`}>
                    <View style={tw`flex-1 mr-2.5`}>
                      <Text style={tw`text-base font-semibold text-slate-900 mb-0.5 leading-snug`} numberOfLines={2}>{item.title}</Text>
                      <Text style={tw`text-xs text-slate-500 font-semibold`}>Code: {item.code}</Text>
                    </View>
                    <View style={badge.style}>
                      <Text style={badge.textStyle}>{badge.label}</Text>
                    </View>
                  </View>

                  {/* Schedule Info */}
                  {item.scheduledAt && (
                    <View style={tw`mb-2.5 bg-blue-50/60 px-3 py-1.5 rounded-xl border border-blue-100`}>
                      <Text style={tw`text-[11px] text-blue-900 font-medium`}>
                        🗓 Availability: {formatLocalDateTime(item.scheduledAt)}
                        {item.closesAt ? ` until ${formatLocalDateTime(item.closesAt)}` : ''}
                      </Text>
                    </View>
                  )}

                  {/* Meta Stats Row */}
                  <View style={tw`flex-row justify-around items-center bg-slate-50 rounded-xl py-2 px-1.5 mb-3 border border-slate-200/80`}>
                    <View style={tw`items-center flex-1`}>
                      <Text style={tw`text-xs text-slate-500 font-semibold`}>Exam duration</Text>
                      <Text style={tw`text-xs font-semibold text-slate-900 mt-0.5`}>{item.durationMinutes} Mins</Text>
                    </View>
                    <View style={tw`w-px h-6 bg-slate-200`} />
                    <View style={tw`items-center flex-1`}>
                      <Text style={tw`text-xs text-slate-500 font-semibold`}>Questions</Text>
                      <Text style={tw`text-xs font-extrabold text-slate-900 mt-0.5`}>{item.totalQuestions}</Text>
                    </View>
                    <View style={tw`w-px h-6 bg-slate-200`} />
                    <View style={tw`items-center flex-1`}>
                      <Text style={tw`text-xs text-slate-500 font-semibold`}>Max Marks</Text>
                      <Text style={tw`text-xs font-extrabold text-slate-900 mt-0.5`}>{item.totalMarks}</Text>
                    </View>
                  </View>

                  {/* Launch / Resume Button */}
                  <TouchableOpacity
                    style={[tw`bg-blue-600 rounded-xl py-3 items-center`, isResume ? tw`bg-sky-600` : null]}
                    onPress={() => onSelectExam(item)}
                    activeOpacity={0.8}
                  >
                    <Text style={tw`text-white text-xs font-semibold`}>
                      {isResume ? 'Resume examination' : 'Start examination'}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            }}
          />
        </Animated.View>
      )}
    </View>
  );
};
