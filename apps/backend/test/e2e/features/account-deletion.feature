Feature: Suppression de compte
  En tant que joueur
  Je veux supprimer mon compte
  Pour que mes données personnelles soient effacées

  Scenario: Un mauvais mot de passe ne supprime rien
    Given je suis connecté en tant que "suppr-mdp@test.com" avec le mot de passe "password123"
    When j'envoie une requête DELETE authentifiée sur "/users/me" avec le body:
      """
      { "password": "mauvais-mot-de-passe" }
      """
    Then le statut de réponse est 403
    When j'envoie une requête GET authentifiée sur "/users/me"
    Then le statut de réponse est 200

  Scenario: Un corps sans mot de passe est refusé
    Given je suis connecté en tant que "suppr-vide@test.com" avec le mot de passe "password123"
    When j'envoie une requête DELETE authentifiée sur "/users/me" avec le body:
      """
      {}
      """
    Then le statut de réponse est 400

  Scenario: Après suppression, le jeton et le mot de passe ne marchent plus et l'email est libre
    Given je suis connecté en tant que "suppr-ok@test.com" avec le mot de passe "password123"
    And "suppr-ok@test.com" possède 100 pièces d'or
    # Le compte possède de vraies données (booster ouvert, cartes) : la
    # suppression traverse les clés étrangères sur une vraie base.
    When j'envoie une requête POST authentifiée sur "/boosters/{cheapBoosterId}/buy"
    Then le statut de réponse est 201
    When j'envoie une requête POST authentifiée sur "/boosters/{cheapBoosterId}/open"
    Then le statut de réponse est 201
    And la réponse contient un champ "cards"
    When j'envoie une requête DELETE authentifiée sur "/users/me" avec le body:
      """
      { "password": "password123" }
      """
    Then le statut de réponse est 200
    And la réponse contient un champ "deleted"
    When j'envoie une requête GET authentifiée sur "/users/me"
    Then le statut de réponse est 401
    When j'envoie une requête POST non authentifiée sur "/auth/login" avec le body:
      """
      { "email": "suppr-ok@test.com", "password": "password123" }
      """
    Then le statut de réponse est 401
    When j'envoie une requête POST non authentifiée sur "/auth/register" avec le body:
      """
      { "username": "suppr_ok", "email": "suppr-ok@test.com", "password": "password123" }
      """
    Then le statut de réponse est 201

  Scenario: Le pseudo réservé aux comptes supprimés est refusé à l'inscription
    When j'envoie une requête POST non authentifiée sur "/auth/register" avec le body:
      """
      { "username": "Joueur supprimé #1", "email": "squat@test.com", "password": "password123" }
      """
    Then le statut de réponse est 400
    And la réponse contient le texte "Ce pseudo est réservé"
    When j'envoie une requête POST non authentifiée sur "/auth/register" avec le body:
      """
      { "username": "joueur supprime #2", "email": "squat2@test.com", "password": "password123" }
      """
    Then le statut de réponse est 400

  Scenario: L'acheteur d'une vente voit le vendeur supprimé anonymisé dans son historique
    Given je suis connecté en tant que "suppr-vendeur@test.com" avec le mot de passe "password123"
    And "suppr-vendeur@test.com" possède 100 pièces d'or
    When j'envoie une requête GET authentifiée sur "/users/me"
    Then je sauvegarde l'id sous "vendeurId"
    When j'envoie une requête POST authentifiée sur "/boosters/{cheapBoosterId}/buy"
    Then le statut de réponse est 201
    When j'envoie une requête POST authentifiée sur "/transactions/listing" avec le body:
      """
      { "productType": "BOOSTER", "productId": {cheapBoosterId}, "quantity": 1, "unitPrice": 50 }
      """
    Then le statut de réponse est 201
    And je sauvegarde l'id sous "venteId"
    Given je suis connecté en tant que "suppr-acheteur@test.com" avec le mot de passe "password123"
    And "suppr-acheteur@test.com" possède 100 pièces d'or
    When j'envoie une requête POST authentifiée sur "/transactions/{venteId}/buy"
    Then le statut de réponse est 201
    Given je suis connecté en tant que "suppr-vendeur@test.com" avec le mot de passe "password123"
    When j'envoie une requête DELETE authentifiée sur "/users/me" avec le body:
      """
      { "password": "password123" }
      """
    Then le statut de réponse est 200
    Given je suis connecté en tant que "suppr-acheteur@test.com" avec le mot de passe "password123"
    When j'envoie une requête GET authentifiée sur "/transactions/history"
    Then le statut de réponse est 200
    And la réponse contient le texte "Joueur supprimé #{vendeurId}"
    And la réponse ne contient pas le texte "suppr_vendeur"

  Scenario: Le vendeur ne voit plus le pseudo d'un acheteur supprimé dans ses notifications
    Given je suis connecté en tant que "notif-vendeur@test.com" avec le mot de passe "password123"
    And "notif-vendeur@test.com" possède 100 pièces d'or
    When j'envoie une requête POST authentifiée sur "/boosters/{cheapBoosterId}/buy"
    Then le statut de réponse est 201
    When j'envoie une requête POST authentifiée sur "/transactions/listing" avec le body:
      """
      { "productType": "BOOSTER", "productId": {cheapBoosterId}, "quantity": 1, "unitPrice": 50 }
      """
    Then le statut de réponse est 201
    And je sauvegarde l'id sous "venteId"
    Given je suis connecté en tant que "notif-acheteur@test.com" avec le mot de passe "password123"
    And "notif-acheteur@test.com" possède 100 pièces d'or
    When j'envoie une requête GET authentifiée sur "/users/me"
    Then je sauvegarde l'id sous "acheteurId"
    When j'envoie une requête POST authentifiée sur "/transactions/{venteId}/buy"
    Then le statut de réponse est 201
    Given je suis connecté en tant que "notif-vendeur@test.com" avec le mot de passe "password123"
    When j'envoie une requête GET authentifiée sur "/notifications"
    Then la réponse contient le texte "notif_acheteur"
    Given je suis connecté en tant que "notif-acheteur@test.com" avec le mot de passe "password123"
    When j'envoie une requête DELETE authentifiée sur "/users/me" avec le body:
      """
      { "password": "password123" }
      """
    Then le statut de réponse est 200
    Given je suis connecté en tant que "notif-vendeur@test.com" avec le mot de passe "password123"
    When j'envoie une requête GET authentifiée sur "/notifications"
    Then le statut de réponse est 200
    And la réponse contient le texte "Joueur supprimé #{acheteurId}"
    And la réponse ne contient pas le texte "notif_acheteur"
