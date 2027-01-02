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

  Scenario: With as many tries, the most recently practised skill state wins
    Given the tablet has synced "bonds-10" for "Comet" as "mastered", last seen at 2000
    When the laptop syncs "bonds-10" for "Comet" as "practising", last seen at 1000
    Then the laptop is told "bonds-10" for "Comet" is "mastered"

  Scenario: With as many tries, a newer skill state replaces an older one
    Given the tablet has synced "bonds-10" for "Comet" as "practising", last seen at 1000
    When the laptop syncs "bonds-10" for "Comet" as "mastered", last seen at 2000
    Then the family has "bonds-10" for "Comet" as "mastered"

  Scenario: A long spell of practice is not overwritten by one later try
    Given the tablet has synced "bonds-10" for "Comet" as "mastered", last seen at 1000, after 30 tries
    When the laptop syncs "bonds-10" for "Comet" as "practising", last seen at 2000, after 1 try
    Then the laptop is told "bonds-10" for "Comet" is "mastered"
    And the family has "bonds-10" for "Comet" as "mastered" after 30 tries

  Scenario: A skill state with more tries replaces one with fewer
    Given the laptop has synced "bonds-10" for "Comet" as "practising", last seen at 2000, after 1 try
    When the tablet syncs "bonds-10" for "Comet" as "mastered", last seen at 1000, after 30 tries
    Then the family has "bonds-10" for "Comet" as "mastered" after 30 tries

  Scenario: Two joined players keep the richer skill state of the two
    Given the tablet has synced "bonds-10" for "Comet" as "practising", last seen at 2000, after 1 try
    And the laptop has synced a newer player "Comet 2" with "bonds-10" as "mastered", last seen at 1000, after 30 tries
    When the laptop joins "Comet 2" into "Comet"
    Then the family has "bonds-10" for "Comet" as "mastered" after 30 tries
    And nothing is kept under "Comet 2"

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

  Scenario: Two players who are the same child become one
    Given the tablet has synced 3 stars for "Comet" on "make10:1"
    And the laptop has synced a newer player "Comet 2" with 2 stars on "make10:2"
    And the laptop has synced an attempt by "Comet 2"
    When the laptop joins "Comet 2" into "Comet"
    Then the laptop is told that "Comet 2" is now "Comet"
    And the family has 3 stars for "Comet" on "make10:1"
    And the family has 2 stars for "Comet" on "make10:2"
    And every attempt belongs to "Comet"
    And nothing is kept under "Comet 2"

  Scenario: Progress made under the old player still reaches the child
    Given the newer player "Comet 2" has been joined into "Comet"
    When the tablet syncs 3 stars for "Comet 2" on "make10:3"
    Then the family has 3 stars for "Comet" on "make10:3"
    And nothing is kept under "Comet 2"

  Scenario: A device that has not heard about the join does not undo it
    Given the newer player "Comet 2" has been joined into "Comet"
    When the tablet syncs "Comet 2" as a player of their own
    Then the tablet is told that "Comet 2" is now "Comet"

  Scenario: Only the newer player can be joined into the older one
    Given the laptop has synced a newer player "Comet 2" with 2 stars on "make10:2"
    When the laptop joins "Comet" into "Comet 2"
    Then the family still has "Comet" and "Comet 2" as two players

  Scenario: Deleting removes everything the service holds about a family
    Given the tablet has synced 3 stars for "Comet" on "make10:1"
    And the tablet has synced an attempt by "Comet"
    And the tablet has synced the treat "pizza night" for "rocket-pad", written at 1000
    When the tablet deletes the family's online copy
    Then asking for the family's progress is answered with 410
    And no table holds anything about the family except that its code was deleted

  Scenario: A device that still has the code cannot bring a deleted family back
    Given the tablet has deleted the family's online copy
    When the laptop tries to sync 3 stars for "Comet" on "make10:1"
    Then the answer is 410
    And no table holds anything about the family except that its code was deleted

  Scenario: Deleting with a code nobody has used deletes nothing
    When someone deletes with a code nobody has used
    Then the answer is 404

  Scenario: Deleting one family leaves the others alone
    Given another family with the child "Nova"
    When the tablet deletes the family's online copy
    Then the other family still has "Nova"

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

  Scenario: A burst from one address is turned away, and other addresses are not
    When one address asks for progress until it is refused
    Then the answer is 429
    And about 60 requests were let through first
    And the game at "https://amitm30.github.io" can read that it must wait
    And another address is still served

  Scenario: Guessing family codes is limited too
    When one address guesses family codes until it is refused
    Then the answer is 429
    And about 60 requests were let through first

  Scenario: The browser's questions before a request are not counted
    When one address asks permission to sync 130 times
    Then the same address can still read its progress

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
