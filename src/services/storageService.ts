import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';
import { compressImageFile, validateUploadFile } from '../lib/validation';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('ফাইল পড়তে ব্যর্থ হয়েছে'));
    reader.readAsDataURL(blob);
  });
}

export async function uploadTransportDocument(
  file: File,
  folder: 'people' | 'vehicles' | 'incidents',
  entityId: string,
  useCloudStorage: boolean
): Promise<string> {
  const validationErr = validateUploadFile(file);
  if (validationErr) {
    throw new Error(validationErr);
  }

  const processedBlob = await compressImageFile(file);

  if (useCloudStorage) {
    try {
      const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const storageRef = ref(storage, `transport/${folder}/${entityId}/${safeName}`);
      await uploadBytes(storageRef, processedBlob, {
        contentType: file.type.startsWith('image/') ? 'image/jpeg' : file.type,
      });
      return await getDownloadURL(storageRef);
    } catch (err) {
      // Fallback to compressed inline DataURL if Storage bucket isn't initialized yet
      console.warn('Firebase Storage fallback to compressed DataURL:', err);
    }
  }

  if (processedBlob.size > 450 * 1024) {
    throw new Error('অফলাইন/লোকাল সংরক্ষণের জন্য ছবি বা পিডিএফ ৪৫০ কিলোবাইটের কম হতে হবে');
  }
  return blobToDataUrl(processedBlob);
}
