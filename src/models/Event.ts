import { HydratedDocument, Model, Schema, Types, model } from 'mongoose';
import { EVENT_CATEGORIES, EventCategory } from '../utils/constants';

export interface IEvent {
  title: string;
  description: string;
  date: Date;
  location: string;
  capacity: number;
  category: EventCategory;
  association: Types.ObjectId;
  createdBy?: Types.ObjectId | null;
  isPublished: boolean;
  registeredCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export type EventModel = Model<IEvent>;
export type EventDocument = HydratedDocument<IEvent>;

const eventSchema = new Schema<IEvent, EventModel>(
  {
    title: {
      type: String,
      required: [true, "Le titre de l'événement est obligatoire."],
      trim: true,
      minlength: [3, 'Le titre doit contenir au moins 3 caractères.'],
      maxlength: [120, 'Le titre ne doit pas dépasser 120 caractères.'],
    },
    description: {
      type: String,
      required: [true, 'La description est obligatoire.'],
      trim: true,
      maxlength: [5000, 'La description ne doit pas dépasser 5000 caractères.'],
    },
    date: { type: Date, required: [true, 'La date est obligatoire.'] },
    location: {
      type: String,
      required: [true, 'Le lieu est obligatoire.'],
      trim: true,
      maxlength: [150, 'Le lieu ne doit pas dépasser 150 caractères.'],
    },
    capacity: {
      type: Number,
      required: [true, 'La capacité est obligatoire.'],
      min: [1, 'La capacité doit être d’au moins 1 place.'],
      max: [10000, 'La capacité ne peut pas dépasser 10 000 places.'],
      validate: { validator: Number.isInteger, message: 'La capacité doit être un nombre entier.' },
    },
    category: { type: String, enum: { values: EVENT_CATEGORIES, message: 'Catégorie invalide.' }, required: [true, 'La catégorie est obligatoire.'] },
    association: { type: Schema.Types.ObjectId, ref: 'Association', required: [true, "L'association organisatrice est obligatoire."] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    isPublished: { type: Boolean, default: false },
    registeredCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);

eventSchema.index({ date: 1 });
eventSchema.index({ association: 1, date: 1 });
eventSchema.index({ isPublished: 1, date: 1 });

eventSchema.virtual('registrations', { ref: 'Registration', localField: '_id', foreignField: 'event' });

export const Event = model<IEvent, EventModel>('Event', eventSchema);
