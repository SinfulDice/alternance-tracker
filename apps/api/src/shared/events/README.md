# shared/events

Vide pour l'instant.

Ici vivra le **bus d'événements interne** : un module pourra annoncer « il s'est passé quelque chose »
(ex. `application.status_changed`) sans connaître les modules qui réagissent (historique, relances, stats).
C'est ce qui permettra d'ajouter les relances automatiques ou le récap quotidien sans modifier le module
`applications`.

À créer quand le premier besoin apparaît (voir `docs/roadmap.md`).
