import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { type ThemeColors } from '@/theme/colors';
import { useThemedStyles } from '@/theme/ThemeContext';
import { radius } from '@/theme/spacing';
import { typography } from '@/theme/typography';

interface MemberAvatarProps {
  displayName: string;
  /** Thành viên là mình: nền màu chính; người khác: nền nhạt. */
  isMe?: boolean;
  size?: number;
  /** Dùng `marginLeft: -12` để xếp chồng lệch trên thẻ nhóm. */
  style?: StyleProp<ViewStyle>;
}

/** Hình tròn chữ cái đầu của tên gọi (US15); chỉ trang trí, tên đầy đủ luôn có chữ đi kèm. */
export function MemberAvatar({ displayName, isMe = false, size = 40, style }: MemberAvatarProps) {
  const styles = useThemedStyles(createStyles);
  const initial = [...displayName.trim()][0]?.toLocaleUpperCase('vi') ?? '?';
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.circle,
        { width: size, height: size },
        isMe ? styles.me : styles.other,
        style,
      ]}
    >
      <Text style={[styles.initial, isMe ? styles.initialMe : styles.initialOther]}>{initial}</Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  circle: {
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bgCard,
  },
  me: { backgroundColor: colors.primary },
  other: { backgroundColor: colors.primaryLight },
  initial: { ...typography.sectionTitle },
  initialMe: { color: colors.onPrimary },
  initialOther: { color: colors.primary },
});
