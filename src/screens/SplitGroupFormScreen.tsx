import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { MemberAvatar } from '@/components/MemberAvatar';
import { TextField } from '@/components/TextField';
import { TopBar } from '@/components/TopBar';
import { MAX_GROUP_MEMBERS, MIN_GROUP_MEMBERS } from '@/logic/splitGroup';
import { createSplitGroup, SplitGroupError } from '@/storage/splitGroups';
import { type ThemeColors } from '@/theme/colors';
import { useThemeColors, useThemedStyles } from '@/theme/ThemeContext';
import { elevation, radius, spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';

const MAX_GROUP_NAME = 40;
const MAX_MEMBER_NAME = 30;
const SAVE_ERROR_TEXT = 'Chưa lưu được. Thử lại.';

interface DraftMember {
  key: number;
  displayName: string;
  isMe: boolean;
}

/** SplitGroupFormScreen (US15, AC1): tên nhóm 1–40, 2..20 thành viên; "Tôi" có sẵn và không xoá được. */
export function SplitGroupFormScreen() {
  const colors = useThemeColors();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [name, setName] = useState('');
  const [members, setMembers] = useState<DraftMember[]>([{ key: 0, displayName: 'Tôi', isMe: true }]);
  const [newName, setNewName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | undefined>();
  // Khoá đồng bộ chống bấm đúp "Lưu nhóm" cùng tick.
  const busyRef = useRef(false);
  const nextKey = useRef(1);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const trimmedName = name.trim();
  const trimmedNew = newName.trim();
  const full = members.length >= MAX_GROUP_MEMBERS;
  const canAdd = trimmedNew.length >= 1 && !full && !saving;
  const canSave =
    trimmedName.length >= 1 &&
    trimmedName.length <= MAX_GROUP_NAME &&
    members.length >= MIN_GROUP_MEMBERS &&
    members.length <= MAX_GROUP_MEMBERS &&
    !saving;

  const addMember = () => {
    if (!canAdd) return;
    setMembers((current) => [...current, { key: nextKey.current++, displayName: trimmedNew, isMe: false }]);
    setNewName('');
    setError(undefined);
  };

  const removeMember = (key: number) => {
    if (busyRef.current) return;
    setMembers((current) => current.filter((m) => m.key !== key || m.isMe));
  };

  const onSave = async () => {
    if (busyRef.current || !canSave) return;
    busyRef.current = true;
    setSaving(true);
    setError(undefined);
    try {
      const { group } = await createSplitGroup({
        name: trimmedName,
        members: members.map((m) => ({ displayName: m.displayName, isMe: m.isMe })),
      });
      if (mountedRef.current) router.replace({ pathname: '/groups/[id]', params: { id: group.id } });
    } catch (e) {
      busyRef.current = false;
      if (!mountedRef.current) return;
      setSaving(false);
      setError(e instanceof SplitGroupError ? e.message : SAVE_ERROR_TEXT);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <TopBar variant="back-title" title="Tạo nhóm mới" onBack={() => router.back()} />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextField
          label="Tên nhóm"
          value={name}
          onChangeText={(text) => {
            setName([...text].slice(0, MAX_GROUP_NAME).join(''));
            setError(undefined);
          }}
          placeholder="Ví dụ: Phòng trọ 302"
          editable={!saving}
        />

        <Text style={styles.sectionTitle} accessibilityRole="header">
          {`Thành viên (${members.length}/${MAX_GROUP_MEMBERS})`}
        </Text>
        <View style={styles.card}>
          {members.map((m) => (
            <View key={m.key} style={styles.memberRow}>
              <MemberAvatar displayName={m.displayName} isMe={m.isMe} size={36} />
              <Text style={styles.memberName} numberOfLines={1}>
                {m.isMe ? `${m.displayName} (Bạn)` : m.displayName}
              </Text>
              {m.isMe ? null : (
                <Pressable
                  onPress={() => removeMember(m.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`Xoá ${m.displayName}`}
                  style={styles.removeButton}
                >
                  <Text style={styles.removeText}>Xoá</Text>
                </Pressable>
              )}
            </View>
          ))}
        </View>

        <View style={styles.addRow}>
          <TextInput
            value={newName}
            onChangeText={(text) => setNewName([...text].slice(0, MAX_MEMBER_NAME).join(''))}
            placeholder="Tên thành viên"
            placeholderTextColor={colors.textSecondary}
            editable={!full && !saving}
            returnKeyType="done"
            onSubmitEditing={addMember}
            accessibilityLabel="Tên thành viên"
            style={styles.input}
          />
          <Pressable
            onPress={addMember}
            disabled={!canAdd}
            accessibilityRole="button"
            accessibilityLabel="+ Thêm thành viên"
            accessibilityState={{ disabled: !canAdd }}
            style={[styles.addButton, !canAdd && styles.addButtonDisabled]}
          >
            <Text style={[styles.addText, !canAdd && styles.addTextDisabled]}>+ Thêm</Text>
          </Pressable>
        </View>
        <Text style={styles.hint}>
          {full
            ? `Tối đa ${MAX_GROUP_MEMBERS} thành viên`
            : members.length < MIN_GROUP_MEMBERS
              ? `Cần ít nhất ${MIN_GROUP_MEMBERS} thành viên. Chỉ cần nhập tên gọi, không cần số điện thoại.`
              : 'Chỉ cần nhập tên gọi, không cần số điện thoại.'}
        </Text>

        {error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}

        <Button label="Lưu nhóm" onPress={onSave} disabled={!canSave} />
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgPage },
  content: { paddingHorizontal: spacing.page, paddingBottom: spacing.xl, gap: spacing.lg },
  sectionTitle: { ...typography.sectionTitle, color: colors.textPrimary },
  card: {
    paddingHorizontal: spacing.card,
    borderRadius: radius.card,
    backgroundColor: colors.bgCard,
    borderWidth: 1,
    borderColor: colors.border,
    ...elevation.sm,
  },
  memberRow: {
    minHeight: spacing.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  memberName: { ...typography.body, flex: 1, color: colors.textPrimary },
  removeButton: {
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: { ...typography.body, color: colors.dangerText },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    ...typography.body,
    flex: 1,
    minHeight: spacing.touch,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radius.control,
    borderColor: colors.border,
    backgroundColor: colors.bgCard,
    color: colors.textPrimary,
  },
  addButton: {
    minHeight: spacing.touch,
    minWidth: spacing.touch,
    paddingHorizontal: spacing.md,
    borderRadius: radius.control,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonDisabled: { backgroundColor: colors.border },
  addText: { ...typography.sectionTitle, color: colors.primary },
  addTextDisabled: { color: colors.textSecondary },
  hint: { ...typography.caption, color: colors.textSecondary },
  error: { ...typography.caption, color: colors.dangerText },
});
