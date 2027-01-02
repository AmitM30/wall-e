@browser
Feature: A child's progress follows them between devices
  A parent links devices once with a family code. After that the children
  just play, and the parent can look in from anywhere.

  Scenario: A family code made on one device works on a second device
    Given "Comet", age 5, plays on the tablet
    When a parent makes a family code on the tablet
    And enters that code on the brand-new laptop before making any player
    Then "Comet" is on the laptop's "Who is playing?" screen

  Scenario: Stars earned on one device show on the other
    Given "Orbit", age 11, plays on the tablet and the laptop with one family code
    When "Orbit" lands mission 1 on the tablet
    And the hub reopens on the laptop
    Then the laptop's hub shows the stars "Orbit" earned

  Scenario: The progress page shows every child from a third device
    Given "Comet", age 5, and "Orbit", age 11, play on the tablet with a family code
    And "Orbit" has landed mission 1 on the tablet
    When a parent opens the progress page on a phone and enters the family code
    Then the page shows "Comet" and "Orbit"
    And it shows the stars, rank and minutes "Orbit" played today
    And it shows what "Orbit" played this week, by game

  Scenario: Playing offline still works, and the attempts arrive later
    Given "Orbit", age 11, plays on the tablet with a family code
    And the tablet goes offline
    When "Orbit" lands mission 1 on the tablet
    Then "Orbit" still gets stars on the tablet
    And the family's progress has no attempts yet
    When the tablet comes back online and the hub reopens
    Then the family's progress has every attempt from the tablet

  Scenario: A device that is turned away for asking too often loses nothing
    Given "Orbit", age 11, plays on the tablet with a family code
    And the tablet goes offline
    And "Orbit" has landed mission 1 on the tablet
    And the family's network has used up its requests for this minute
    When the tablet comes back online and the hub reopens
    Then the sync service turns the tablet away
    And the family's progress has no attempts yet
    And "Orbit" still gets stars on the tablet
    When the family's network gets a new address and the hub reopens on the tablet
    Then the family's progress has every attempt from the tablet

  Scenario: A long spell offline is not undone by one later try on another device
    Given "Orbit", age 11, plays on the tablet and the laptop with one family code
    And the tablet goes offline
    And "Orbit" has practised 30 tries on the tablet
    And "Orbit" has practised 1 try on the laptop
    When the hub reopens on the laptop
    And the tablet comes back online and the hub reopens
    And the hub reopens on the laptop
    Then the tablet, the laptop and the family all have the 30 tries

  Scenario: An erased device that practises again does not undo the family's practice
    Given "Comet", age 5, plays on the tablet with a family code
    And "Comet" has practised 30 tries on the tablet
    And the hub reopens on the tablet
    And "Comet", age 5, plays on the laptop
    And "Comet" has practised 1 try on the laptop
    When a parent enters the family code on the laptop
    And the parent says they are the same child, and confirms
    And the hub reopens on the tablet
    Then the tablet, the laptop and the family all have the 30 tries

  Scenario: A treat written on one device waits on the other
    Given "Orbit", age 11, plays on the tablet and the laptop with one family code
    When a parent writes the treat "Pizza night" for the Rocket pad on the tablet
    And the hub reopens on the laptop
    Then the parent page on the laptop shows the treat "Pizza night" for the Rocket pad

  Scenario: A child with a player on two devices becomes one player
    Given "Comet", age 5, plays on the tablet with a family code
    And "Comet", age 5, plays on the laptop
    And a parent taps "Open now" for "Lunar Lander" and "Comet" on the laptop
    And "Comet" has landed mission 1 on the laptop
    When a parent enters the family code on the laptop
    Then the parent page on the laptop points out that "Comet" is there twice
    When the parent says they are the same child, and confirms
    Then the laptop has one "Comet", with the stars earned on the laptop
    When the hub reopens on the tablet
    Then the tablet has one "Comet", with the stars earned on the laptop

  Scenario: A device with its own player links to the family
    Given "Comet", age 5, plays on the tablet with a family code
    And "Orbit", age 11, plays on the laptop
    When a parent enters the family code on the laptop
    And the hub reopens on the tablet
    Then the tablet has the players "Comet" and "Orbit"
    And the laptop has the players "Comet" and "Orbit"

  Scenario: A join reaches the other device, also when the first sync after it fails
    Given "Comet", age 5, plays on the tablet and the laptop with one family code
    And "Orbit", age 11, is made on the tablet as well
    And the hub reopens on the laptop
    And the laptop has the players "Comet" and "Orbit"
    When a parent joins "Orbit" into "Comet" on the tablet, while the sync service cannot be reached
    And the hub reopens on the tablet
    And the hub reopens on the laptop
    Then the laptop has the one player "Comet"

  Scenario: A player made offline arrives
    Given "Comet", age 5, plays on the tablet and the laptop with one family code
    And the tablet goes offline
    And "Orbit", age 11, is made on the tablet as well
    When the tablet comes back online and the hub reopens
    And the hub reopens on the laptop
    Then the laptop has the players "Comet" and "Orbit"

  Scenario: A parent deletes the online copy
    Given "Orbit", age 11, plays on the tablet and the laptop with one family code
    And "Orbit" has landed mission 1 on the tablet
    When a parent chooses to delete the online copy on the tablet
    Then a box warns that the online copy can never be recovered
    When the parent confirms
    Then the tablet is no longer linked, and still has the stars "Orbit" earned
    And the progress page finds no family for that code
    When the hub reopens on the laptop
    Then the laptop is no longer linked, and still has the player "Orbit"

  Scenario: A parent changes their mind about deleting
    Given "Orbit", age 11, plays on the tablet with a family code
    When a parent chooses to delete the online copy on the tablet
    And the parent cancels
    Then the tablet is still linked
    And the family's online copy is still there

  Scenario: A mistyped family code is refused
    Given "Comet", age 5, plays on the tablet
    When a parent enters a code nobody has used on the tablet
    Then the parent is told no family has that code
    And the tablet is not linked

  Scenario: Without a family code, nothing leaves the device
    Given "Orbit", age 11, plays on the tablet
    When "Orbit" lands mission 1 on the tablet
    And the hub reopens on the tablet
    Then the tablet has sent nothing to the sync service

  Scenario: Progress saved before this update is kept and synced
    Given the tablet holds progress saved by the previous version
    When the game opens on the tablet
    Then the saved player, stars and attempts are still there
    When a parent makes a family code on the tablet
    Then the family's progress has every attempt from the tablet
