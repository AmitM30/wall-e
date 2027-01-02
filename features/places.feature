@browser
Feature: The places the family builds
  After the Moon Base come Mars Camp and the Ring Station. The hub shows the
  place being built, and arrows lead back to the finished ones.

  Scenario: A full Moon Base is shown once more, and then leads on to Mars Camp
    Given "Orbit", age 11, plays on the tablet
    And "Orbit" has earned 52 stars on the tablet
    Then the tablet's hub shows "Moon Base", complete
    And the arrow forward on the tablet pulses
    When the hub reopens on the tablet
    Then the tablet's hub shows "Mars Camp", with the next building at 70
    When "Orbit" taps the arrow back on the tablet
    Then the tablet's hub shows "Moon Base", complete
    And the tablet's hub does not name "Mars Camp"
    When "Orbit" taps the arrow forward on the tablet
    Then the tablet's hub shows "Mars Camp", with the next building at 70

  Scenario: A gift on the arrow leads to a treat ready on a finished place
    Given "Orbit", age 11, plays on the tablet
    When a parent writes the treat "Pizza night" for the Rocket pad on the tablet
    And "Orbit" has earned 52 stars on the tablet
    And the hub reopens on the tablet
    Then the tablet's hub shows "Mars Camp", with the next building at 70
    And the arrow back on the tablet carries a gift
    When "Orbit" taps the arrow back on the tablet
    And "Orbit" opens the gift on the Rocket pad on the tablet
    Then the treat card on the tablet says "Pizza night"

  Scenario: A redraw after a sync leaves the child on the place they browsed to
    Given "Orbit", age 11, plays on the tablet and the laptop with one family code
    And "Orbit" has earned 52 stars on the laptop
    When "Orbit" lands mission 1 on the tablet
    And a parent looks in on the laptop while the sync service is slow to answer
    And "Orbit" taps the arrow back on the laptop
    And the family's new stars reach the hub on the laptop
    Then the laptop's hub shows "Moon Base", complete
