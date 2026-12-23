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
