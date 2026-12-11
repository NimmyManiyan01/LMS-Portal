import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Platform,
} from 'react-native';
import tw from 'twrnc';
import { Question, Option, Answer } from '../../types';

interface QuestionCardProps {
  question: Question;
  questionIndex: number;
  totalQuestions: number;
  answer?: Answer;
  onSelectOption: (optionId: string) => void;
  onClearSelection: () => void;
  onToggleMarkForReview: () => void;
}

export const QuestionCard: React.FC<QuestionCardProps> = ({
  question,
  questionIndex,
  totalQuestions,
  answer,
  onSelectOption,
  onClearSelection,
  onToggleMarkForReview,
}) => {
  const selectedOptionId = answer?.selectedOptionId;
  const isMarked = answer?.isMarkedForReview;

  return (
    <ScrollView style={tw`flex-1 bg-slate-50`} contentContainerStyle={tw`p-3.5 pb-6`}>
      {/* Question Header Card */}
      <View style={tw`bg-white rounded-xl p-4 mb-3 border border-slate-200/80 shadow-sm`}>
        <View style={tw`flex-row justify-between items-center mb-2.5`}>
          <Text style={tw`text-xs font-semibold text-blue-600 tracking-wider`}>
            Question {questionIndex + 1} of {totalQuestions}
          </Text>
          <View style={tw`bg-slate-100 px-2 py-0.5 rounded border border-slate-200/80`}>
            <Text style={tw`text-xs font-semibold text-slate-700`}>
              +{question.marks} / -{question.negativeMarks}
            </Text>
          </View>
        </View>

        <Text style={tw`text-base leading-snug font-semibold text-slate-900`}>
          {question.questionText}
        </Text>

        {/* Code Snippet if present */}
        {question.codeSnippet ? (
          <View style={tw`bg-slate-900 rounded-xl p-3 mt-2.5 border border-slate-700`}>
            <Text
              style={[
                tw`text-sky-400 text-xs`,
                { fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
              ]}
            >
              {question.codeSnippet}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Options List */}
      <View style={tw`mb-3`}>
        {question.options.map((opt: Option) => {
          const isSelected =
            String(selectedOptionId || '').trim().toLowerCase() ===
            String(opt.id || '').trim().toLowerCase();
          return (
            <TouchableOpacity
              key={opt.id}
              style={[
                tw`flex-row items-center bg-white border border-slate-200/80 rounded-xl py-3 px-3.5 mb-2 shadow-xs`,
                isSelected ? tw`border-blue-600 bg-blue-50/70` : null,
              ]}
              onPress={() => onSelectOption(opt.id)}
              activeOpacity={0.8}
            >
              <View
                style={[
                  tw`w-7 h-7 rounded-lg border border-slate-300 items-center justify-center mr-3 bg-white`,
                  isSelected ? tw`border-blue-600 bg-blue-600` : null,
                ]}
              >
                <Text
                  style={[
                    tw`text-xs font-semibold text-slate-600`,
                    isSelected ? tw`text-white` : null,
                  ]}
                >
                  {opt.id}
                </Text>
              </View>
              <Text
                style={[
                  tw`text-sm text-slate-800 flex-1 font-medium`,
                  isSelected ? tw`text-blue-900 font-semibold` : null,
                ]}
              >
                {opt.text}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Action Controls Row */}
      <View style={tw`flex-row flex-wrap justify-between items-center bg-white rounded-xl p-2.5 border border-slate-200/80 gap-2`}>
        <TouchableOpacity
          style={[
            tw`py-1.5 px-3 rounded-lg border border-slate-200 bg-slate-50 flex-shrink`,
            isMarked ? tw`bg-purple-100/80 border-purple-300` : null,
          ]}
          onPress={onToggleMarkForReview}
          activeOpacity={0.8}
        >
          <Text
            style={[
              tw`text-xs text-slate-600 font-semibold`,
              isMarked ? tw`text-purple-800` : null,
            ]}
          >
            {isMarked ? '★ Marked for Review' : '☆ Mark for Review'}
          </Text>
        </TouchableOpacity>

        {selectedOptionId ? (
          <TouchableOpacity style={tw`py-1.5 px-3 flex-shrink`} onPress={onClearSelection} activeOpacity={0.8}>
            <Text style={tw`text-xs font-semibold text-red-600`}>Clear Choice</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </ScrollView>
  );
};
