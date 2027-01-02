@browser
Feature: Badges show what a child can do
  Each badge on a child's sash stands for something they can do. Badges come from
  the stars they have earned, so they follow the child from device to device.

  Scenario: A new player's sash waits for its first badge
    Given "Comet", age 5, plays on the tablet
    When "Comet" opens their card on the tablet
    Then the sash on the tablet has twelve badges, each only an outline

  Scenario: A badge still to be earned says how to earn it
    Given "Comet", age 5, plays on the tablet
    When "Comet" opens their card on the tablet
    And "Comet" taps the badge "Making 5" on the tablet
    Then the voice on the tablet says "Making 5. Get 2 stars on Make 10, level 1."
    And the card on the tablet shows the same words

  Scenario: A first landing earns badges
    Given "Orbit", age 11, plays on the tablet
    When "Orbit" lands mission 1 on the tablet
    Then the end screen on the tablet shows the new badges "First landing", "Feather landing" and "Fuel saver"
    And the voice on the tablet says "New badge! First landing. Feather landing. Fuel saver."
    When "Orbit" goes back to the hub on the tablet
    And "Orbit" opens their card on the tablet
    Then the sash on the tablet has those badges, and the others are outlines
    When "Orbit" taps the badge "First landing" on the tablet
    Then the voice on the tablet says "First landing."
    And the card on the tablet shows the same words

  Scenario: A badge earned on one device is on the sash on the other
    Given "Orbit", age 11, plays on the tablet and the laptop with one family code
    When "Orbit" lands mission 1 on the tablet
    Then the end screen on the tablet shows the new badges "First landing", "Feather landing" and "Fuel saver"
    When the hub reopens on the laptop
    Then the laptop's hub shows the stars "Orbit" earned
    When "Orbit" opens their card on the laptop
    Then the sash on the laptop has those badges, and the others are outlines

  Scenario: Each player has their own sash, and the card is the way to switch
    Given "Comet", age 5, and "Orbit", age 11, play on the tablet with a family code
    And "Orbit" has landed mission 1 on the tablet
    When "Orbit" goes back to the hub on the tablet
    And "Orbit" switches to "Comet" from their card on the tablet
    And "Comet" opens their card on the tablet
    Then the sash on the tablet has twelve badges, each only an outline

  Scenario: News from another device does not close a card the child has open
    Given "Orbit", age 11, plays on the tablet and the laptop with one family code
    And "Orbit" has landed mission 1 on the tablet
    When the hub reopens on the laptop over a slow connection
    And "Orbit" opens their card on the laptop
    And the news from the tablet arrives on the laptop
    Then the card is still open on the laptop
    When "Orbit" closes their card on the laptop
    Then the laptop's hub shows the stars "Orbit" earned
