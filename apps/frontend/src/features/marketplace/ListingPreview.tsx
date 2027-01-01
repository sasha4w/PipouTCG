import { useState } from "react";
import { useTranslation } from "react-i18next";
import { IconBooster, IconBundle } from "../../components/Icons";
import CardFace from "../cards/CardFace";
import CardInspect from "../fight/CardInspect";
import {
  ProductType,
  type Transaction,
} from "../../services/transaction.service";

interface ListingPreviewProps {
  listing: Transaction;
  name: string;
}

/** Vignette d'une annonce : la carte vendue (touche pour la lire), sinon une icône. */
export default function ListingPreview({ listing, name }: ListingPreviewProps) {
  const { t } = useTranslation();
  const [inspecting, setInspecting] = useState(false);
  const { card } = listing;
  const Icon = listing.productType === ProductType.BUNDLE ? IconBundle : IconBooster;

  return (
    <div className="marketplace-listing__preview">
      {card ? (
        <button
          type="button"
          className="marketplace-listing__card"
          aria-label={t("marketplace.inspect", { name })}
          onClick={() => setInspecting(true)}
        >
          <CardFace card={card} size="sm" />
        </button>
      ) : (
        <div className="marketplace-listing__icon">
          <Icon size={40} color="#7a1c3b" />
        </div>
      )}
      <span className="marketplace-listing__qty">×{listing.quantity}</span>
      {card && inspecting && (
        <CardInspect card={card} onClose={() => setInspecting(false)} />
      )}
    </div>
  );
}
