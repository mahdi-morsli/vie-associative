import { HydratedDocument, Model, Schema, model } from 'mongoose';
import { isHttpUrl } from '../utils/validation';

export interface IAssociation {
  name: string;
  nameKey?: string;
  description: string;
  contactEmail: string;
  contactPhone?: string;
  logoUrl?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type AssociationModel = Model<IAssociation>;
export type AssociationDocument = HydratedDocument<IAssociation>;

const associationSchema = new Schema<IAssociation, AssociationModel>(
  {
    name: {
      type: String,
      required: [true, "Le nom de l'association est obligatoire."],
      trim: true,
      minlength: [2, 'Le nom doit contenir au moins 2 caractères.'],
      maxlength: [80, 'Le nom ne doit pas dépasser 80 caractères.'],
    },
    nameKey: { type: String, select: false },
    description: {
      type: String,
      required: [true, 'La description est obligatoire.'],
      trim: true,
      maxlength: [2000, 'La description ne doit pas dépasser 2000 caractères.'],
    },
    contactEmail: {
      type: String,
      required: [true, "L'email de contact est obligatoire."],
      trim: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Adresse email de contact invalide.'],
    },
    contactPhone: { type: String, trim: true, maxlength: [30, 'Le téléphone ne doit pas dépasser 30 caractères.'] },
    logoUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      validate: { validator: (v: string) => !v || isHttpUrl(v), message: "L'adresse du logo doit commencer par http:// ou https://." },
    },
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        const out = ret as Record<string, unknown>;
        delete out.nameKey;
        delete out.__v;
        return out;
      },
    },
  },
);

associationSchema.pre('validate', function () {
  if (this.name) this.nameKey = this.name.trim().toLocaleLowerCase('fr');
});

associationSchema.index({ nameKey: 1 }, { unique: true });

associationSchema.virtual('events', { ref: 'Event', localField: '_id', foreignField: 'association' });
associationSchema.virtual('managers', { ref: 'User', localField: '_id', foreignField: 'association' });

export const Association = model<IAssociation, AssociationModel>('Association', associationSchema);
