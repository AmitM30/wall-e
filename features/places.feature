@browser
Feature: The places the family builds
  After the Moon Base come Mars Camp and the Ring Station. The hub shows one
  place at a time, and arrows lead back to the finished ones.

  Scenario: A full Moon Base leads on to Mars Camp, and can still be looked back at
    Given "Orbit", age 11, plays on the tablet
    And "Orbit" has earned 52 stars on the tablet
    Then the tablet's hub shows "Mars Camp", with the next building at 70
    When "Orbit" taps the arrow back on the tablet
    Then the tablet's hub shows "Moon Base", complete
    And the tablet's hub does not name "Mars Camp"
    When "Orbit" taps the arrow forward on the tablet
    Then the tablet's hub shows "Mars Camp", with the next building at 70

  Scenario: A treat ready on a finished place is shown first
    Given "Orbit", age 11, plays on the tablet
    When a parent writes the treat "Pizza night" for the Rocket pad on the tablet
    And "Orbit" has earned 52 stars on the tablet
    Then the tablet's hub shows "Moon Base", complete
    When "Orbit" opens the gift on the Rocket pad on the tablet
    Then the treat card on the tablet says "Pizza night"
    When "Orbit" shuts the treat card on the tablet
    And "Orbit" taps the arrow forward on the tablet
    Then the tablet's hub shows "Mars Camp", with the next building at 70
