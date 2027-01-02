import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { userService } from "../services/user.service";
import { questService } from "../services/quest.service";
import Loading from "../components/Loading";
import HeroCard from "../features/profile/HeroCard";
import StatsPanel from "../features/profile/StatsPanel";
import CollectionPanel from "../features/profile/CollectionPanel";
import QuestsPanel from "../features/profile/QuestsPanel";
import PrivacyButton from "../components/PrivacyButton";
import OpeningModal, {
  type OpeningTarget,
} from "../features/opening/OpeningModal";
import Button from "../components/Button";
import { IconCollection, IconStats } from "../components/Icons";
import "./Profile.css";
import { useTranslation } from "react-i18next";
import { QUERY_KEYS } from "../utils/querykeys";

type Tab = "collection" | "stats";

export default function Profile() {
  const [tab, setTab] = useState<Tab>("collection");
  const [openingTarget, setOpeningTarget] = useState<OpeningTarget | null>(
    null,
  );
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const {
    data: profile,
    isLoading: l1,
    isError,
  } = useQuery({
    queryKey: QUERY_KEYS.myStats,
    queryFn: () => userService.getMyStats(),
  });

  const { data: inventory, isLoading: l2 } = useQuery({
    queryKey: QUERY_KEYS.inventory,
    queryFn: () => userService.getMyInventory(),
  });

  const { data: quests, isLoading: l3 } = useQuery({
    queryKey: QUERY_KEYS.quests,
    queryFn: () => questService.getMyQuests(),
  });

  const loading = l1 || l2 || l3;

  // `?tab=` vient d'un lien vers les missions ou les succès, sous le reste du
  // profil. L'image suivante passe après la restauration du défilement.
  const missionsRef = useRef<HTMLDivElement>(null);
  const showMissions = searchParams.has("tab") && !loading;
  useEffect(() => {
    if (!showMissions) return;
    const frame = requestAnimationFrame(() =>
      missionsRef.current?.scrollIntoView({ block: "start" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [showMissions]);

  const isPrivate = profile?.isPrivate ?? false;

  const handleTogglePrivacy = async () => {
    if (!profile) return;
    const res = await userService.togglePrivacy(profile.id);
    queryClient.setQueryData<typeof profile>(QUERY_KEYS.myStats, (prev) =>
      prev ? { ...prev, isPrivate: res.isPrivate } : prev,
    );
  };

  const handleOpeningDone = () => {
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.inventory });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.collection });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.quests });
  };

  if (loading) return <Loading message={t("profile.loading")} />;
  if (isError)
    return (
      <div className="profile-state profile-state--error">
        {t("profile.error")}
      </div>
    );
  if (!profile || !inventory || !quests) return null;

  return (
    <div className="profile-page">
      <HeroCard profile={profile} />
      <PrivacyButton isPrivate={isPrivate} onToggle={handleTogglePrivacy} />

      <div className="profile-tabs">
        <Button
          variant="ghost-bordeaux"
          active={tab === "collection"}
          className="profile-tab-btn"
          onClick={() => setTab("collection")}
        >
          <span className="profile-tab-btn__icon">
            <IconCollection size={22} />
          </span>
          {t("profile.collection_tab")}
        </Button>
        <Button
          variant="ghost-bordeaux"
          active={tab === "stats"}
          className="profile-tab-btn"
          onClick={() => setTab("stats")}
        >
          <span className="profile-tab-btn__icon">
            <IconStats size={22} />
          </span>
          {t("profile.stats_tab")}
        </Button>
      </div>

      {tab === "collection" && (
        <CollectionPanel
          inventory={inventory}
          onOpenBooster={setOpeningTarget}
        />
      )}

      {tab === "stats" && <StatsPanel stats={profile.stats} />}

      <div ref={missionsRef}>
        <QuestsPanel
          initialTab={
            searchParams.get("tab") === "achievements"
              ? "ACHIEVEMENTS"
              : undefined
          }
        />
      </div>

      {openingTarget && (
        <OpeningModal
          target={openingTarget}
          onClose={() => setOpeningTarget(null)}
          onDone={handleOpeningDone}
        />
      )}
    </div>
  );
}
