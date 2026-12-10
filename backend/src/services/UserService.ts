import { UserModel } from '../models/User';
import { VaultDocumentModel } from '../models/Document';
import { ShareModel } from '../models/Share';
import { NotFoundError } from '../utils/errors';
import { toSafeUserDto } from './AuthService';

export class UserService {
  static async getProfile(userId: string) {
    const user = await UserModel.findById(userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return toSafeUserDto(user);
  }

  static async listAllUsers() {
    const users = await UserModel.find().sort({ createdAt: -1 });
    const enriched = await Promise.all(
      users.map(async (u) => {
        const [documentCount, activeShareCount] = await Promise.all([
          VaultDocumentModel.countDocuments({ ownerId: u._id, deletedAt: null }),
          ShareModel.countDocuments({ ownerId: u._id, status: 'ACTIVE' })
        ]);
        return {
          ...toSafeUserDto(u),
          documentCount,
          activeShareCount
        };
      })
    );
    return enriched;
  }
}
