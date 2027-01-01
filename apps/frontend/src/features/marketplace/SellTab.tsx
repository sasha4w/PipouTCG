import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type Transaction,
  type UpdateListingData,
} from "../../services/transaction.service";
import Button from "../../components/Button";
import SalesHistory from "./sales-history/SalesHistory";
import type { SalesPlayer } from "./sales-history/salesScope";
import ListingEditForm from "./ListingEditForm";
import ListingPreview from "./ListingPreview";
import "./SellTab.css";
import "./ListingCard.css";

interface SellTabProps {
  userListings: Transaction[] | undefined;
  me: SalesPlayer | undefined;
  /** Vente ouverte depuis la boîte de réception. */
  highlightSaleId: number | null;
  loadingAction: number | null;
  loadingUpdate: number | null;
  getDisplayName: (listing: Transaction) => string;
  /** Quantité maximale possible pour l'annonce (en vente + inventaire). */
  getMaxQuantity: (listing: Transaction) => number;
  onCreateListing: () => void;
  onCancelListing: (id: number) => void;
  onUpdateListing: (id: number, data: UpdateListingData) => void;
}

const SellTab = ({
  userListings,
  me,
  highlightSaleId,
  loadingAction,
  loadingUpdate,
  getDisplayName,
  getMaxQuantity,
  onCreateListing,
  onCancelListing,
  onUpdateListing,
}: SellTabProps) => {
  const { t } = useTranslation();
  const [editingId, setEditingId] = useState<number | null>(null);

  const submitEdit = (id: number, data: UpdateListingData) => {
    onUpdateListing(id, data);
    setEditingId(null);
  };

  return (
    <div className="marketplace-sell">
      <h2 className="marketplace-section__title">
        {t("marketplace.sell.title")}
      </h2>
      <div className="marketplace-header-actions">
        <Button onClick={onCreateListing}>
          {t("marketplace.sell.btn_create")}
        </Button>
      </div>

      <div className="marketplace-listings">
        {userListings?.length === 0 ? (
          <p className="marketplace-empty">{t("marketplace.sell.empty")}</p>
        ) : (
          userListings?.map((listing: Transaction) => {
            const isEditing = editingId === listing.id;
            const isActioning = loadingAction === listing.id;
            const isUpdating = loadingUpdate === listing.id;
            const busy = isActioning || isUpdating;

            if (isEditing) {
              return (
                <ListingEditForm
                  key={listing.id}
                  listing={listing}
                  name={getDisplayName(listing)}
                  maxQuantity={getMaxQuantity(listing)}
                  busy={busy}
                  onSubmit={(data) => submitEdit(listing.id, data)}
                  onCancel={() => setEditingId(null)}
                />
              );
            }

            return (
              <div
                key={listing.id}
                className="marketplace-listing"
              >
                <ListingPreview
                  listing={listing}
                  name={getDisplayName(listing)}
                />

                <div className="marketplace-listing__body">
                  <h3 className="marketplace-listing__name">
                    {getDisplayName(listing)}
                  </h3>
                  <span className="marketplace-listing__unit-price">
                    {t("marketplace.sell.unit_price", {
                      price: listing.unitPrice,
                    })}
                  </span>
                  {listing.quantity > 1 && (
                    <span className="marketplace-listing__total">
                      {t("marketplace.sell.total", {
                        total: listing.unitPrice * listing.quantity,
                      })}
                    </span>
                  )}
                  <div className="marketplace-listing__actions">
                    <Button
                      variant="ghost-bordeaux"
                      size="sm"
                      onClick={() => setEditingId(listing.id)}
                      disabled={busy}
                    >
                      {t("marketplace.sell.btn_edit")}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => onCancelListing(listing.id)}
                      disabled={busy}
                    >
                      {isActioning ? "..." : t("marketplace.sell.btn_cancel")}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <h2 className="marketplace-section__title marketplace-section__title--history">
        {t("marketplace.sell.history_title")}
      </h2>
      <SalesHistory
        key={highlightSaleId ?? "none"}
        emptyMessage={t("marketplace.sell.history_empty")}
        me={me}
        initialScope="my-sales"
        highlightSaleId={highlightSaleId}
      />
    </div>
  );
};

export default SellTab;
