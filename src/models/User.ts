import { HydratedDocument, Model, Schema, Types, model } from 'mongoose';
import { USER_ROLES, UserRole } from '../utils/constants';
import { verifyPassword } from '../utils/password';
import { EMAIL_PATTERN } from '../utils/validation';

export interface IUser {
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  association?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserMethods {
  comparePassword(plain: string): Promise<boolean>;
}

export type UserModel = Model<IUser, object, IUserMethods>;
export type UserDocument = HydratedDocument<IUser, IUserMethods>;

const userSchema = new Schema<IUser, UserModel, IUserMethods>(
  {
    firstName: {
      type: String,
      required: [true, 'Le prénom est obligatoire.'],
      trim: true,
      maxlength: [60, 'Le prénom ne doit pas dépasser 60 caractères.'],
    },
    lastName: {
      type: String,
      required: [true, 'Le nom est obligatoire.'],
      trim: true,
      maxlength: [60, 'Le nom ne doit pas dépasser 60 caractères.'],
    },
    email: {
      type: String,
      required: [true, "L'email est obligatoire."],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [EMAIL_PATTERN, 'Adresse email invalide.'],
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: USER_ROLES, default: 'student', required: true },
    association: {
      type: Schema.Types.ObjectId,
      ref: 'Association',
      default: null,
      required: [
        function (this: IUser) {
          return this.role === 'association_manager';
        },
        'Un responsable associatif doit être rattaché à une association.',
      ],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        const out = ret as Record<string, unknown>;
        delete out.passwordHash;
        delete out.__v;
        return out;
      },
    },
  },
);

userSchema.method('comparePassword', function comparePassword(this: UserDocument, plain: string) {
  return verifyPassword(plain, this.passwordHash);
});

userSchema.index({ role: 1 });
userSchema.index({ association: 1 });

export const User = model<IUser, UserModel>('User', userSchema);
