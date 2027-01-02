import { describe, it, expect } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "../../i18n";
import ListingPreview from "../../features/marketplace/ListingPreview";
import {
  ProductType,
  TransactionStatus,
  type Transaction,
} from "../../services/transaction.service";
import type { Card } from "../../services/card.service";

const card: Card = {
  id: 10,
  name: "Capitaine Gribouille",
  rarity: "rare",
  type: "monster",
  atk: 3,
  hp: 4,
  cost: 2,
  image: null,
  cardSet: { id: 1, name: "Base" },
};

const listing = (overrides: Partial<Transaction> = {}): Transaction => ({
  id: 1,
  productType: ProductType.CARD,
  productId: 10,
  quantity: 2,
  unitPrice: 100,
  totalPrice: 200,
  status: TransactionStatus.PENDING,
  createdAt: "2026-09-30",
  seller: { id: 1, username: "seller" },
  ...overrides,
});

describe("ListingPreview", () => {
  it("affiche la carte vendue à la place de l'icône", () => {
    const { container } = render(
      <ListingPreview listing={listing({ card })} name={card.name} />,
    );

    expect(container.querySelector(".marketplace-listing__card")).toBeInTheDocument();
    expect(container.querySelector(".marketplace-listing__icon")).toBeNull();
    expect(screen.getByText("×2")).toBeInTheDocument();
  });

  it("ouvre la carte en grand quand on la touche", () => {
    render(<ListingPreview listing={listing({ card })} name={card.name} />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Capitaine Gribouille/ }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("garde l'icône pour un booster", () => {
    const { container } = render(
      <ListingPreview
        listing={listing({ productType: ProductType.BOOSTER, card: null })}
        name="Booster Base"
      />,
    );

    expect(container.querySelector(".marketplace-listing__card")).toBeNull();
    expect(container.querySelector(".marketplace-listing__icon svg")).toBeInTheDocument();
  });
});
