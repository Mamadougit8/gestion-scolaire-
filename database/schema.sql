-- =====================================================================
--  GESTION SCOLAIRE (2nd cycle) : base MySQL / MariaDB pour XAMPP
--  Importer dans phpMyAdmin : onglet « Importer » (page d'accueil,
--  sans choisir de base) puis choisir ce fichier.
--  Les colonnes « supprime_le » servent de CORBEILLE : un élément
--  supprimé n'est pas effacé, il est seulement marqué.
-- =====================================================================
CREATE DATABASE IF NOT EXISTS gestion_scolaire CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE gestion_scolaire;
SET NAMES utf8mb4;

-- Paramètres de l'école (nom, année scolaire, directeur, poids de l'examen)
CREATE TABLE parametres (
    cle      VARCHAR(40)  NOT NULL PRIMARY KEY,
    valeur   VARCHAR(255) NOT NULL
) ENGINE=InnoDB;

-- Comptes qui peuvent se connecter au site
CREATE TABLE utilisateurs (
    id            BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    nom           VARCHAR(120) NOT NULL,
    identifiant   VARCHAR(60)  NOT NULL UNIQUE,
    mot_de_passe  VARCHAR(255) NOT NULL,          -- toujours haché, jamais en clair
    cree_le       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Classes et filières (ex. 7e année, 8e année, 9e année, 7e B ...)
CREATE TABLE classes (
    id          BIGINT NOT NULL PRIMARY KEY,
    nom         VARCHAR(60) NOT NULL UNIQUE,
    frais       INT NOT NULL DEFAULT 0,           -- frais de scolarité (FCFA)
    supprime_le DATETIME NULL
) ENGINE=InnoDB;

CREATE TABLE matieres (
    id          BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    nom         VARCHAR(80) NOT NULL UNIQUE,
    supprime_le DATETIME NULL
) ENGINE=InnoDB;

-- Quelle matière est enseignée dans quelle classe, avec quel coefficient
CREATE TABLE classe_matieres (
    classe_id    BIGINT NOT NULL,
    matiere_id   BIGINT NOT NULL,
    coefficient  DECIMAL(4,2) NOT NULL DEFAULT 1,
    PRIMARY KEY (classe_id, matiere_id),
    FOREIGN KEY (classe_id)  REFERENCES classes(id)  ON DELETE CASCADE,
    FOREIGN KEY (matiere_id) REFERENCES matieres(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE enseignants (
    id          BIGINT NOT NULL PRIMARY KEY,
    nom         VARCHAR(120) NOT NULL,
    telephone   VARCHAR(30) NULL,
    matiere_id  BIGINT NULL,
    supprime_le DATETIME NULL,
    FOREIGN KEY (matiere_id) REFERENCES matieres(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Dans quelles classes chaque enseignant intervient
CREATE TABLE affectations (
    enseignant_id BIGINT NOT NULL,
    classe_id     BIGINT NOT NULL,
    PRIMARY KEY (enseignant_id, classe_id),
    FOREIGN KEY (enseignant_id) REFERENCES enseignants(id) ON DELETE CASCADE,
    FOREIGN KEY (classe_id)     REFERENCES classes(id)     ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE eleves (
    id              BIGINT NOT NULL PRIMARY KEY,
    matricule       VARCHAR(30) NULL UNIQUE,
    nom             VARCHAR(150) NOT NULL,
    sexe            ENUM('F','M') NULL,
    date_naissance  DATE NULL,
    lieu_naissance  VARCHAR(120) NULL,
    parent          VARCHAR(120) NULL,            -- parent ou tuteur
    telephone       VARCHAR(30) NULL,             -- téléphone du parent
    adresse         VARCHAR(255) NULL,
    photo           MEDIUMTEXT NULL,              -- photo de la carte scolaire
    classe_id       BIGINT NOT NULL,
    supprime_le     DATETIME NULL,
    FOREIGN KEY (classe_id) REFERENCES classes(id)
) ENGINE=InnoDB;

-- Notes : une note de classe et une note d'examen par matière et par trimestre
CREATE TABLE notes (
    id          BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    eleve_id    BIGINT NOT NULL,
    matiere_id  BIGINT NOT NULL,
    trimestre   TINYINT NOT NULL,
    type        ENUM('classe','examen') NOT NULL,
    valeur      DECIMAL(4,2) NOT NULL,
    UNIQUE (eleve_id, matiere_id, trimestre, type),
    CHECK (trimestre BETWEEN 1 AND 3),
    CHECK (valeur BETWEEN 0 AND 20),
    FOREIGN KEY (eleve_id)   REFERENCES eleves(id)   ON DELETE CASCADE,
    FOREIGN KEY (matiere_id) REFERENCES matieres(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Absences et retards, avec leur motif
CREATE TABLE absences (
    eleve_id   BIGINT NOT NULL,
    date_jour  DATE NOT NULL,
    type       ENUM('absence','retard') NOT NULL,
    motif      VARCHAR(40) NOT NULL DEFAULT 'Sans motif connu',
    PRIMARY KEY (eleve_id, date_jour),
    FOREIGN KEY (eleve_id) REFERENCES eleves(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- L'appel a-t-il été fait pour cette classe ce jour-là ?
CREATE TABLE appels (
    classe_id  BIGINT NOT NULL,
    date_jour  DATE NOT NULL,
    PRIMARY KEY (classe_id, date_jour),
    FOREIGN KEY (classe_id) REFERENCES classes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE paiements (
    id            BIGINT NOT NULL PRIMARY KEY,
    eleve_id      BIGINT NOT NULL,
    montant       INT NOT NULL,
    mode          VARCHAR(20) NOT NULL,           -- Espèces ou Orange Money
    reference     VARCHAR(60) NULL,               -- n° de transaction Orange Money
    date_paiement DATE NOT NULL,
    supprime_le   DATETIME NULL,
    CHECK (montant > 0),
    FOREIGN KEY (eleve_id) REFERENCES eleves(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Décision de fin d'année modifiée à la main (sinon calculée par le site)
CREATE TABLE decisions (
    eleve_id  BIGINT NOT NULL PRIMARY KEY,
    decision  ENUM('Admis','Redouble') NOT NULL,
    FOREIGN KEY (eleve_id) REFERENCES eleves(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Emploi du temps : horaires de chaque classe, puis matière de chaque case
CREATE TABLE creneaux (
    classe_id  BIGINT NOT NULL,
    ordre      TINYINT NOT NULL,
    libelle    VARCHAR(40) NOT NULL,
    PRIMARY KEY (classe_id, ordre),
    FOREIGN KEY (classe_id) REFERENCES classes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE emploi_du_temps (
    classe_id   BIGINT NOT NULL,
    jour        TINYINT NOT NULL,                 -- 0 = lundi ... 5 = samedi
    creneau     TINYINT NOT NULL,
    matiere_id  BIGINT NOT NULL,
    PRIMARY KEY (classe_id, jour, creneau),
    FOREIGN KEY (classe_id)  REFERENCES classes(id)  ON DELETE CASCADE,
    FOREIGN KEY (matiere_id) REFERENCES matieres(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------
-- Données de départ : 3 classes du 2nd cycle et leurs matières
-- ---------------------------------------------------------------
INSERT INTO parametres (cle, valeur) VALUES ('pe', '2');

INSERT INTO classes (id, nom, frais) VALUES
  (1, '7e année', 6000), (2, '8e année', 8000), (3, '9e année', 10000);

INSERT INTO matieres (nom) VALUES
  ('Mathématiques'), ('Français'), ('Physique-Chimie'), ('SVT'),
  ('Histoire-Géo'), ('Anglais'), ('EPS');

INSERT INTO classe_matieres (classe_id, matiere_id, coefficient)
SELECT c.id, m.id,
       CASE m.nom WHEN 'Mathématiques' THEN 4 WHEN 'Français' THEN 4
                  WHEN 'Physique-Chimie' THEN 3 WHEN 'SVT' THEN 2
                  WHEN 'Histoire-Géo' THEN 2 WHEN 'Anglais' THEN 2 ELSE 1 END
FROM classes c CROSS JOIN matieres m;