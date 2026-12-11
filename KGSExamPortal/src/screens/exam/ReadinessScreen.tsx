import React, { useState } from 'react';
import { View, ScrollView, Text } from 'react-native';
import tw from 'twrnc';
import { Header } from '../../components/common/Header';
import { ReadinessChecklist } from '../../components/exam/ReadinessChecklist';
import { Exam } from '../../types';
import * as examApi from '../../api/examApi';
import { useExam } from '../../context/ExamContext';

interface ReadinessScreenProps {
  exam: Exam;
  onBack: () => void;
  onExamStarted: () => void;
}

export const ReadinessScreen: React.FC<ReadinessScreenProps> = ({
  exam,
  onBack,
  onExamStarted,
}) => {
  const { loadAttemptQuestions } = useExam();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLaunch = async () => {
    setStarting(true);
    setError(null);
    const startRes = await examApi.startExam(exam._id);

    if (startRes.data?.attemptId) {
      const loaded = await loadAttemptQuestions(startRes.data.attemptId);
      setStarting(false);
      if (loaded) {
        onExamStarted();
      } else {
        setError('Failed to load examination questions. Please retry.');
      }
    } else {
      setStarting(false);
      setError(startRes.error || 'Unable to start or resume examination attempt.');
    }
  };

  return (
    <View style={tw`flex-1 bg-slate-50`}>
      <Header title="System Readiness Check" subtitle={exam.title} onBack={onBack} />
      <ScrollView contentContainerStyle={tw`p-4 pb-10`}>
        {error ? (
          <View style={tw`bg-red-50 border border-red-200 rounded-xl p-3.5 mb-3`}>
            <Text style={tw`text-red-700 text-xs font-bold text-center`}>{error}</Text>
          </View>
        ) : null}
        <ReadinessChecklist
          exam={exam}
          cameraRequired={true}
          onProceed={handleLaunch}
          loading={starting}
        />
      </ScrollView>
    </View>
  );
};
