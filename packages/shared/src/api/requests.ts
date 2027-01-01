import type {
  Archetype,
  CardType,
  ChargeMode,
  DrakonElement,
  DrakonStage,
  EquipmentSlot,
  Rarity,
  SupportType,
} from "../enums/card";
import type { BannerItemType, CardNumber, ProductType } from "../enums/commerce";
import type {
  ConditionOperator,
  QuestConditionType,
  QuestResetType,
  QuestRewardType,
} from "../enums/quest";
import type { CardEffect } from "../game/effect";

// Corps de requête envoyés par le front. Les DTOs du backend les implémentent :
// un écart entre les deux casse la compilation.

// ─── Auth ─────────────────────────────────────────────────────────────────────

export interface LoginRequest {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface RegisterRequest {
  username: string;
  email: string;
  password: string;
}

/** Règles d'inscription, vérifiées par le formulaire et par l'API. */
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;
export const PASSWORD_MIN_LENGTH = 6;

/** Champ déjà pris par un autre compte (réponse 409 de `/auth/register`). */
export type RegisterConflictField = "email" | "username";

/** Corps de la réponse 409 de `/auth/register`. */
export interface RegisterConflictResponse {
  statusCode: 409;
  error: "Conflict";
  message: string;
  field: RegisterConflictField;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}

/** Corps de `PATCH /account/password`. */
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

/** Les autres appareils sont déconnectés ; ce jeton garde celui-ci connecté. */
export interface ChangePasswordResponse {
  message: string;
  access_token: string;
}

/** Corps de `POST /account/delete` : le mot de passe confirme la demande. */
export interface DeleteAccountRequest {
  password: string;
}

/** Ce qui bloque une action sur le compte : mauvais mot de passe, partie en cours. */
export type AccountErrorField = "password" | "match";

/** Corps des refus 400 et 409 des routes `/account`. */
export interface AccountErrorResponse {
  statusCode: 400 | 409;
  error: string;
  message: string;
  field: AccountErrorField;
}

/** Ce qu'un joueur voit du compte d'un autre dans les échanges. */
export interface PublicPlayer {
  id: number;
  username: string;
}

// ─── Cards & sets ─────────────────────────────────────────────────────────────

export interface CreateCardRequest {
  name: string;
  description?: string;
  rarity: Rarity;
  type: CardType;
  atk: number;
  hp: number;
  cardSetId: number;
  imageId?: number;
  cost?: number;
  supportType?: SupportType;
  equipmentSlot?: EquipmentSlot;
  isTerrain?: boolean;
  chargeMax?: number;
  chargeMode?: ChargeMode;
  archetype?: Archetype;
  element?: DrakonElement;
  lineage?: string;
  stage?: DrakonStage;
  effects?: CardEffect[];
}

export type UpdateCardRequest = Partial<CreateCardRequest>;

export interface CreateCardSetRequest {
  name: string;
}

export interface UpdateCardSetRequest {
  name?: string;
}

// ─── Decks ────────────────────────────────────────────────────────────────────

export interface DeckCardEntry {
  userCardId: number;
  quantity: number;
}

export interface CreateDeckRequest {
  name: string;
  cards: DeckCardEntry[];
}

export interface SetDeckFavoriteRequest {
  favorite: boolean;
}

// ─── Achats (annonce, booster, bundle, bannière) ──────────────────────────────

export interface BuyRequest {
  quantity?: number;
}

/** Quantités autorisées pour une ouverture groupée de boosters */
export const OPEN_BOOSTER_QUANTITIES = [1, 5, 10] as const;
export type OpenBoosterQuantity = (typeof OPEN_BOOSTER_QUANTITIES)[number];

/** POST /boosters/:id/open — corps optionnel, quantité par défaut 1 */
export interface OpenBoosterRequest {
  quantity?: OpenBoosterQuantity;
}

// ─── Marketplace ──────────────────────────────────────────────────────────────

export interface CreateListingRequest {
  productType: ProductType;
  productId: number;
  quantity: number;
  unitPrice: number;
}

export interface UpdateListingRequest {
  unitPrice?: number;
  quantity?: number;
}

// ─── Shop ─────────────────────────────────────────────────────────────────────

export interface CreateBoosterRequest {
  name: string;
  cardNumber: CardNumber;
  cardSetId: number;
  price: number;
}

export type UpdateBoosterRequest = Partial<CreateBoosterRequest>;

export interface CreateBundleRequest {
  name: string;
  price?: number;
}

export interface UpdateBundleRequest {
  name?: string;
  price?: number;
}

export interface BundleItemEntry {
  cardId?: number;
  boosterId?: number;
  quantity?: number;
}

export interface AddBundleContentRequest {
  items: BundleItemEntry[];
}

export interface UpdateBundleContentRequest {
  quantity: number;
}

export interface CreateBannerRequest {
  title: string;
  description?: string;
  imageUrl?: string;
  itemType: BannerItemType;
  itemId: number;
  itemName: string;
  originalPrice: number;
  bannerPrice: number;
  startDate: string;
  /** Obligatoire uniquement si isPermanent est false/absent */
  endDate?: string;
  isPermanent?: boolean;
  isActive?: boolean;
}

// ─── Quests ───────────────────────────────────────────────────────────────────

export interface QuestCondition {
  type: QuestConditionType;
  amount?: number;
  rarity?: string;
  minRarity?: Rarity;
  setId?: number;
  boosterId?: number;
  level?: number;
}

export interface QuestConditionGroup {
  operator: ConditionOperator;
  conditions: QuestCondition[];
}

export interface CreateQuestRequest {
  title: string;
  description?: string;
  resetType: QuestResetType;
  resetHour?: number;
  resetDayOfWeek?: number;
  endDate?: string;
  conditionGroup: QuestConditionGroup;
  rewardType: QuestRewardType;
  rewardAmount: number;
  rewardItemId?: number;
  isActive?: boolean;
}

export type UpdateQuestRequest = Partial<CreateQuestRequest>;

// ─── Patchnotes ───────────────────────────────────────────────────────────────

/** POST /patchnotes (admin) */
export interface CreatePatchnoteRequest {
  title: string;
  body: string;
}
