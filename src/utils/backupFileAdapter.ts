import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** US10 (ADR-05): lớp mỏng quanh expo, không chứa logic nghiệp vụ; kiểm bằng typecheck và `expo export`. */

export function computeSha256(text: string): Promise<string> {
  return digestStringAsync(CryptoDigestAlgorithm.SHA256, text);
}

/** Ghi file vào cache rồi mở bảng chia sẻ. Cache do hệ điều hành dọn, không giữ bản sao lâu dài. */
export async function shareBackupFile(fileName: string, content: string, mimeType: string): Promise<void> {
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: fileName });
}

/** Trả `null` khi người dùng huỷ chọn file. */
export async function pickBackupJsonFile(): Promise<{ name: string; content: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: '*/*', // Nhiều app lưu trữ gắn MIME sai cho .json; nội dung được kiểm ở parseBackupJson.
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  return { name: asset.name, content: await new File(asset.uri).text() };
}
