import React from 'react';
import { View, Text, Modal, Linking, TouchableOpacity } from 'react-native';
import tw from 'twrnc';
import { Button } from '../common/Button';
import { KgsLogo } from '../common/KgsLogo';

interface UpdateModalProps {
  visible: boolean;
  latestVersionName: string;
  updateUrl?: string;
  releaseNotes?: string;
  onDismiss?: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  visible,
  latestVersionName,
  updateUrl = 'https://play.google.com/store/apps/details?id=com.kgsexamportal',
  releaseNotes,
  onDismiss,
}) => {
  const handleUpdate = () => {
    Linking.openURL(updateUrl).catch(() => {
      // Fallback open play store url
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={tw`flex-1 bg-slate-900/80 justify-center items-center p-5`}>
        <View style={tw`bg-white rounded-2xl p-6 w-full max-w-sm items-center shadow-2xl border border-slate-200`}>
          <View style={tw`mb-3`}>
            <KgsLogo size="sm" />
          </View>

          <View style={tw`w-12 h-12 rounded-full bg-blue-50 border border-blue-200/80 items-center justify-center mb-3`}>
            <Text style={tw`text-2xl text-blue-600`}>🚀</Text>
          </View>

          <Text style={tw`text-lg font-bold text-slate-900 mb-1 text-center`}>
            Update Available (v{latestVersionName})
          </Text>

          <Text style={tw`text-xs text-slate-600 leading-relaxed text-center mb-4`}>
            A new version of KGS Exam Portal is available on Google Play with enhanced performance, design improvements, and live proctoring features.
          </Text>

          {releaseNotes ? (
            <View style={tw`bg-slate-50 border border-slate-200/80 rounded-xl p-3 mb-4 w-full`}>
              <Text style={tw`text-[11px] font-semibold text-slate-700 mb-1`}>What's New:</Text>
              <Text style={tw`text-[11px] text-slate-600 leading-normal`}>{releaseNotes}</Text>
            </View>
          ) : null}

          <Button
            title="Update Now on Google Play"
            onPress={handleUpdate}
            style={tw`w-full mb-2`}
          />

          {onDismiss ? (
            <TouchableOpacity onPress={onDismiss} style={tw`py-2 px-4`} activeOpacity={0.8}>
              <Text style={tw`text-xs font-semibold text-slate-500`}>Remind Me Later</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </Modal>
  );
};
