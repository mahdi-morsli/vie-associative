import { HydratedDocument, Model, Schema, Types, model } from 'mongoose';
import { REGISTRATION_STATUSES, RegistrationStatus } from '../utils/constants';

export interface IRegistration {
  user: Types.ObjectId;
  event: Types.ObjectId;
  status: RegistrationStatus;
  registeredAt: Date;
  cancelledAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type RegistrationModel = Model<IRegistration>;
export type RegistrationDocument = HydratedDocument<IRegistration>;

const registrationSchema = new Schema<IRegistration, RegistrationModel>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    event: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    status: { type: String, enum: REGISTRATION_STATUSES, default: 'confirmed', required: true },
    registeredAt: { type: Date, default: Date.now },
    cancelledAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);

registrationSchema.index({ user: 1, event: 1 }, { unique: true });
registrationSchema.index({ event: 1, status: 1 });

export const Registration = model<IRegistration, RegistrationModel>('Registration', registrationSchema);
