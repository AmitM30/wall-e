@api
Feature: The sync service merges what each device knows
  Two devices can both be right. The service folds them together so that
  nothing a child earned is ever lost, and nothing is counted twice.

  Background:
    Given a family with the child "Comet"

  Scenario: The higher star count wins, whichever device syncs last
    Given the tablet has synced 3 stars for "Comet" on "make10:1"
    When the laptop syncs 1 star for "Comet" on "make10:1"
    Then the laptop is told "Comet" has 3 stars on "make10:1"
    And the family has 3 stars for "Comet" on "make10:1"

  Scenario: Stars on different levels are kept side by side
    Given the tablet has synced 2 stars for "Comet" on "make10:1"
    When the laptop syncs 3 stars for "Comet" on "make10:2"
    Then the family has 2 stars for "Comet" on "make10:1"
    And the family has 3 stars for "Comet" on "make10:2"

  Scenario: The most recently practised skill state wins
    Given the tablet has synced "bonds-10" for "Comet" as "mastered", last seen at 2000
    When the laptop syncs "bonds-10" for "Comet" as "practising", last seen at 1000
    Then the laptop is told "bonds-10" for "Comet" is "mastered"

  Scenario: A newer skill state replaces an older one
    Given the tablet has synced "bonds-10" for "Comet" as "practising", last seen at 1000
    When the laptop syncs "bonds-10" for "Comet" as "mastered", last seen at 2000
    Then the family has "bonds-10" for "Comet" as "mastered"

  Scenario: Sending the same attempt twice counts it once
    Given the tablet has synced an attempt by "Comet"
    When the tablet syncs the same attempt again
    Then the family has 1 attempt

  Scenario: A player made on one device reaches the other
    When the laptop syncs a new player "Orbit"
    Then the tablet is told about the players "Comet" and "Orbit"

  Scenario: Syncing the same player again updates them instead of copying them
    When the laptop syncs "Comet" with age 7
    Then the family has 1 player
    And "Comet" is 7 years old

  Scenario: The newest change to the family treats wins
    Given the tablet has synced the treat "pizza night" for "rocket-pad", written at 1000
    When the laptop syncs the treat "movie night" for "rocket-pad", written at 2000
    Then the family's treat for "rocket-pad" is "movie night"

  Scenario: An older copy of the treats does not undo a newer one
    Given the tablet has synced the treat "movie night" for "rocket-pad", written at 2000
    When the laptop syncs the treat "pizza night" for "rocket-pad", written at 1000
    Then the laptop is told the treat for "rocket-pad" is "movie night"

  Scenario: A device that knows nothing about treats does not remove them
    Given the tablet has synced the treat "pizza night" for "rocket-pad", written at 1000
    When the laptop syncs 2 stars for "Comet" on "make10:1"
    Then the laptop is told the treat for "rocket-pad" is "pizza night"

  Scenario: One bad record does not block the rest
    When the laptop syncs 2 stars for "Comet" on "make10:1" along with a broken attempt
    Then the family has 2 stars for "Comet" on "make10:1"
    And the family has 0 attempts

  Scenario: Families never see each other
    Given another family with the child "Nova"
    Then the family does not include "Nova"

  Scenario: An unknown family code has no progress to show
    When someone asks for progress with a code nobody has used
    Then the answer is 404

  Scenario Outline: Requests that are refused
    When a request arrives <problem>
    Then the answer is <status>

    Examples:
      | problem                         | status |
      | without a family code           | 401    |
      | with a malformed family code    | 401    |
      | with a body over 256 KB         | 413    |
      | with a body that is not JSON    | 400    |
      | from a website we do not own    | 403    |

  Scenario Outline: The game may call from its own addresses
    When a browser at "<origin>" asks permission to sync
    Then permission is granted to "<origin>"

    Examples:
      | origin                     |
      | https://amitm30.github.io  |
      | http://localhost:5173      |
